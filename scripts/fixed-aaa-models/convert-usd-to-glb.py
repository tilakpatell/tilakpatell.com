"""Convert a USD scene using Blender's Python (arguments follow Blender's --)."""

import argparse
import json
import math
from pathlib import Path
import re
import struct
import sys

import bpy
from mathutils import Matrix, Vector
import numpy as np


MIRROR = re.compile(r"chrome|phasma|beskar|c3po|c-3po|gold[-_ ]mirror", re.I)
CLOTH = re.compile(r"cloth|fabric|wool|linen|robe|cape|cloak|textile|jedi", re.I)
COAT = re.compile(r"armou?r|plastoid|obsidian|vader|royal[-_ ]*guard|lacquer|naboo.*(?:yellow|n[-_ ]?1)|"
                  r"n[-_ ]?1.*(?:yellow|starfighter)", re.I)
GLASS = re.compile(r"cornea|canop(?:y|ies)|cockpit.*(?:glass|tint)|(?:glass|tint).*cockpit|windshield", re.I)
DX = re.compile(r"(?:^|[_ .-])(?:dx|directx)(?=$|[_ .-])", re.I)
GL_NORMAL = re.compile(r"(?:^|[_ .-])(?:opengl|plus[_-]y)(?=$|[_ .-])", re.I)
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".tga", ".tif", ".tiff", ".bmp", ".exr"}
MAP_SUFFIX = re.compile(
    r"(?:^|_)(?P<role>base_?colou?r|albedo|diffuse|diff|color|col|"
    r"normals?|nrm|nma|roughness|rough|metallic|metalness|metal|"
    r"ambient_occlusion|occlusion|ao|emissive|emission|emit|orm)"
    r"(?:_(?:dx|directx|gl|opengl|plus_y|[0-9a-f]{5,}))*$"
)
MAP_ROLES = {
    "albedo": {"basecolor", "basecolour", "albedo", "diffuse", "diff", "color", "col"},
    "normal": {"normal", "normals", "nrm", "nma"},
    "roughness": {"roughness", "rough"},
    "metallic": {"metallic", "metalness", "metal"},
    "ao": {"ambientocclusion", "occlusion", "ao"},
    "emissive": {"emissive", "emission", "emit"},
    "orm": {"orm"},
}
CHANNELS = {"Red": 0, "Green": 1, "Blue": 2, "Alpha": 3, "R": 0, "G": 1, "B": 2, "A": 3}
SETTING_NAMES = ("gltf material output", "gltf settings")


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--texture-dir", type=Path)
    parser.add_argument("--target-size", type=float)
    parser.add_argument("--rotate-y", type=float)
    parser.add_argument("--max-tex", type=int, default=2048)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    args.input = args.input.resolve()
    args.output = args.output.resolve()
    if not args.input.is_file() or args.input.suffix.lower() not in {".usd", ".usda", ".usdc"}:
        parser.error("--input must be an existing .usd, .usda, or .usdc file")
    if args.output.suffix.lower() != ".glb" or not args.output.parent.is_dir():
        parser.error("--output must be a .glb path in an existing directory")
    if args.target_size is not None and (not math.isfinite(args.target_size) or args.target_size <= 0):
        parser.error("--target-size must be finite and positive")
    if args.rotate_y is not None and not math.isfinite(args.rotate_y):
        parser.error("--rotate-y must be finite")
    if args.max_tex < 1:
        parser.error("--max-tex must be positive")
    if args.texture_dir is None:
        args.texture_dir = args.input.parent / "textures"
    elif not args.texture_dir.is_dir():
        parser.error("--texture-dir must exist")
    return args


def run_operator(operator, **kwargs):
    properties = operator.get_rna_type().properties
    supported = {key: value for key, value in kwargs.items() if key in properties}
    missing = kwargs.keys() - supported.keys()
    if missing:
        print(f"CONVERT_WARNING {operator.idname()} unsupported options: {', '.join(sorted(missing))}")
    if "FINISHED" not in operator(**supported):
        raise RuntimeError(f"{operator.idname()} did not finish")


def normalized_name(name):
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def split_map_name(name):
    key = normalized_name(Path(name).stem)
    match = MAP_SUFFIX.search(key)
    if not match:
        return key, None
    alias = match["role"].replace("_", "")
    role = next(role for role, aliases in MAP_ROLES.items() if alias in aliases)
    return re.sub(r"(?:_[0-9a-f]{8,})+$", "", key[:match.start()]), role


class TextureSources:
    def __init__(self, directory, usd_path, limit, single_material):
        self.usd_path = usd_path
        self.limit = limit
        self.single_material = single_material
        self.paths = sorted(path for path in directory.rglob("*") if path.suffix.lower() in IMAGE_TYPES and path.is_file())
        self.variants = {}
        self.flipped = 0
        self.resized = 0

    def load(self, path):
        return bpy.data.images.load(str(path.resolve()), check_existing=True)

    def recover(self, node):
        image = node.image
        if image is None or image.size[0]:
            return
        raw = image.filepath.removeprefix("//")
        candidate = self.usd_path.parent / raw
        if candidate.is_file():
            node.image = self.load(candidate)
            return
        matches = [path for path in self.paths if path.name.casefold() == Path(raw).name.casefold()]
        if len(matches) == 1:
            node.image = self.load(matches[0])

    def find(self, material, role, texture_names):
        material_key = re.sub(r"(?:_\d+)+$", "", normalized_name(material.name))
        # USD mesh material names often prefix the actual material with the mesh's name.
        specific_key = material_key.rsplit("_m_", 1)[-1].removeprefix("m_").removeprefix("mat_")
        keys = {key for key in (material_key, specific_key) if key}
        keys.update(key for name in texture_names if (key := split_map_name(name)[0]))
        if self.single_material:
            keys.add(normalized_name(self.usd_path.stem))
        candidates = []
        for path in self.paths:
            key, path_role = split_map_name(path.name)
            if path_role != role:
                continue
            generic = not key
            if generic:
                key = normalized_name(path.parent.name)
            score = max((len(name) for name in keys if key == name or key.endswith("_" + name)), default=0)
            if score or (self.single_material and generic):
                candidates.append((score, path))
        candidates.sort(reverse=True)
        if candidates and (len(candidates) == 1 or candidates[0][0] > candidates[1][0]):
            return self.load(candidates[0][1])
        return None

    def prepared(self, image, color_space, normal=False):
        name = f"{image.name} {Path(image.filepath).stem}"
        flip = normal and DX.search(name) and not GL_NORMAL.search(name)
        key = (image, color_space, bool(flip))
        if key in self.variants:
            return self.variants[key]
        width, height = image.size
        scale = min(1, self.limit / max(width, height))
        dimensions = (max(1, round(width * scale)), max(1, round(height * scale)))
        linear_color = (color_space == "sRGB" and image.is_float
                        and image.colorspace_settings.name == "Linear Rec.709")
        if flip or scale < 1 or linear_color:
            source_space = image.colorspace_settings.name if linear_color else color_space
            pixels = read_pixels(image, source_space, dimensions)
            if linear_color:
                rgb = np.clip(pixels[:, :, :3], 0, 1)
                pixels[:, :, :3] = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055)
            result_name = Path(image.name).stem
            if flip:
                pixels[:, :, 1] = 1 - pixels[:, :, 1]
                result_name += "_opengl"
                self.flipped += 1
            result = pixel_image(result_name, pixels, color_space)
            self.resized += int(scale < 1)
        else:
            result = image
            if image.colorspace_settings.name != color_space:
                result = image.copy()
                result.colorspace_settings.name = color_space
            if not result.packed_file and result.source == "FILE":
                result.pack()
        self.variants[key] = result
        return result


def read_pixels(image, color_space, size):
    temporary = image.copy()
    try:
        temporary.colorspace_settings.name = color_space
        if tuple(temporary.size) != size:
            temporary.scale(*size)
        data = np.empty((size[1], size[0], 4), dtype=np.float32)
        temporary.pixels.foreach_get(data.reshape(-1))
        return data
    finally:
        bpy.data.images.remove(temporary)


def pixel_image(name, pixels, color_space):
    height, width, _ = pixels.shape
    image = bpy.data.images.new(name, width=width, height=height, alpha=True)
    image.colorspace_settings.name = color_space
    image.file_format = "PNG"
    image.pixels.foreach_set(pixels.reshape(-1))
    image.update()
    image.pack()
    return image


def linked_output(socket):
    while socket.is_linked:
        output = socket.links[0].from_socket
        if output.node.type != "REROUTE":
            return output
        socket = output.node.inputs[0]
    return None


def image_channel(socket):
    if socket is None or (output := linked_output(socket)) is None:
        return None
    node = output.node
    if node.type == "NORMAL_MAP":
        return image_channel(node.inputs["Color"])
    if node.type in {"SEPRGB", "SEPARATE_COLOR"}:
        if node.type == "SEPARATE_COLOR" and node.mode != "RGB":
            return None
        source = image_channel(node.inputs[0])
        if source and output.name in CHANNELS:
            return source[0], CHANNELS[output.name]
    if node.type == "TEX_IMAGE" and node.image is not None and node.image.size[0]:
        return node, 3 if output.name == "Alpha" else None
    return None


def upstream_images(socket):
    pending = [socket] if socket is not None else []
    images = set()
    visited = set()
    while pending:
        output = linked_output(pending.pop())
        if output is None or output.node in visited:
            continue
        node = output.node
        visited.add(node)
        if node.type == "TEX_IMAGE":
            images.add(node)
        else:
            pending.extend(node.inputs)
    return images


def missing_map(socket):
    if socket is None or not socket.is_linked:
        return True
    images = upstream_images(socket)
    return bool(images) and all(node.image is None or not node.image.size[0] for node in images)


def vector_key(node):
    output = linked_output(node.inputs["Vector"])
    if output is None:
        return None
    if output.node.type == "UVMAP":
        return ("UV", output.node.uv_map or "")
    return output


def texture_node(tree, image, reference=None):
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    if reference is not None:
        node.extension = reference.extension
        node.interpolation = reference.interpolation
        if (source := linked_output(reference.inputs["Vector"])) is not None:
            tree.links.new(source, node.inputs["Vector"])
    return node


def plug_map(tree, node, socket, role):
    if role == "normal":
        normal = tree.nodes.new("ShaderNodeNormalMap")
        if (vector := linked_output(node.inputs["Vector"])) is not None and vector.node.type == "UVMAP":
            normal.uv_map = vector.node.uv_map
        tree.links.new(node.outputs["Color"], normal.inputs["Color"])
        tree.links.new(normal.outputs["Normal"], socket)
    else:
        tree.links.new(node.outputs["Color"], socket)


def principled(material):
    tree = material.node_tree
    if tree is None:
        material.use_nodes = True
        tree = material.node_tree
    surface_node = next((node for node in tree.nodes if node.type == "OUTPUT_MATERIAL" and node.is_active_output), None)
    if surface_node is None:
        surface_node = tree.nodes.new("ShaderNodeOutputMaterial")
    surface = surface_node.inputs["Surface"]
    output = linked_output(surface)
    if output is not None and output.node.type == "BSDF_PRINCIPLED":
        return output.node
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Metallic"].default_value = material.metallic
    shader.inputs["Roughness"].default_value = material.roughness
    if output is not None:
        previous = output.node
        for old_name, new_name in (("Color", "Base Color"), ("Roughness", "Roughness"), ("Normal", "Normal")):
            if (socket := previous.inputs.get(old_name)) is not None:
                if (link := linked_output(socket)) is not None:
                    tree.links.new(link, shader.inputs[new_name])
                else:
                    shader.inputs[new_name].default_value = socket.default_value
        if previous.type == "EMISSION":
            emission = shader.inputs["Emission Color"]
            emission.default_value = previous.inputs["Color"].default_value
            shader.inputs["Emission Strength"].default_value = previous.inputs["Strength"].default_value
            if (link := linked_output(previous.inputs["Color"])) is not None:
                tree.links.new(link, emission)
    tree.links.new(shader.outputs["BSDF"], surface)
    return shader


def set_unlinked(inputs, name, value):
    if not inputs[name].is_linked:
        inputs[name].default_value = value


def class_defaults(material, inputs, model_name):
    name = material.name
    label = re.split(r"_m_", name, flags=re.I)[-1]
    glass = GLASS.search(name) or (re.search(r"\bglass\b", label.replace("_", " "), re.I) and COAT.search(model_name))
    if MIRROR.search(name):
        set_unlinked(inputs, "Metallic", 1)
        roughness = inputs["Roughness"].default_value
        if not 0.035 <= roughness <= 0.12:
            set_unlinked(inputs, "Roughness", 0.06)
    elif (not inputs["Metallic"].is_linked and not inputs["Roughness"].is_linked
          and inputs["Metallic"].default_value >= 0.99 and inputs["Roughness"].default_value <= 0.01):
        inputs["Metallic"].default_value = 0.15
        inputs["Roughness"].default_value = 0.48

    if not glass and CLOTH.search(label):
        if inputs["Sheen Weight"].default_value == 0:
            set_unlinked(inputs, "Sheen Weight", 0.3)
            set_unlinked(inputs, "Sheen Roughness", 0.6)
            set_unlinked(inputs, "Sheen Tint", (0.22, 0.22, 0.22, 1))
    elif not glass and COAT.search(name) and not re.search(r"droid|rubber", label, re.I):
        if inputs["Coat Weight"].default_value == 0:
            lacquer = re.search(r"vader|obsidian|royal[-_ ]*guard|lacquer|naboo", f"{name} {model_name}", re.I)
            set_unlinked(inputs, "Coat Weight", 0.55 if lacquer else 0.35)
            set_unlinked(inputs, "Coat Roughness", 0.14 if lacquer else 0.24)
    if glass:
        set_unlinked(inputs, "IOR", 1.376)
    return bool(glass)


def occlusion_input(tree, create=False):
    for node in tree.nodes:
        if (node.type == "GROUP" and node.node_tree and node.node_tree.name.lower().startswith(SETTING_NAMES)
                and "Occlusion" in node.inputs):
            return node.inputs["Occlusion"]
    if create:
        group = bpy.data.node_groups.get("glTF Settings")
        if not group:
            group = bpy.data.node_groups.new("glTF Settings", "ShaderNodeTree")
            group.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        node = tree.nodes.new("ShaderNodeGroup")
        node.node_tree = group
        return node.inputs["Occlusion"]
    return None


def bind_orm(tree, node, sockets):
    separate = tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(node.outputs["Color"], separate.inputs["Color"])
    for channel, socket in zip(("Red", "Green", "Blue"), sockets):
        tree.links.new(separate.outputs[channel], socket)


def prepare_orm(material, inputs, textures, known_names, reference):
    tree = material.node_tree
    sockets = (occlusion_input(tree), inputs["Roughness"], inputs["Metallic"])
    sources = [image_channel(socket) for socket in sockets]
    packed = next((node for node, _ in filter(None, sources)
                   if split_map_name(Path(node.image.filepath).name or node.image.name)[1] == "orm"), None)

    for index, role in enumerate(("ao", "roughness", "metallic")):
        if sources[index] is not None or not missing_map(sockets[index]):
            continue
        image = textures.find(material, role, known_names)
        if image is not None:
            sources[index] = (texture_node(tree, image, reference), None)
    if any(source is None for source in sources):
        fallback = textures.find(material, "orm", known_names) if packed is None else None
        if fallback is not None:
            packed = texture_node(tree, fallback, reference)
        if packed is not None:
            for index, source in enumerate(sources):
                if source is None and missing_map(sockets[index]):
                    sources[index] = (packed, index)
    bound = [item[0] for item in sources if item is not None]
    for socket, source in zip(sockets, sources):
        if source is None:
            for node in upstream_images(socket):
                if node.image is not None and node.image.size[0]:
                    node.image = textures.prepared(node.image, "Non-Color")
    if not bound:
        return

    reference = bound[0]
    incompatible = any(
        vector_key(node) != vector_key(reference) or node.extension != reference.extension
        or node.interpolation != reference.interpolation for node in bound[1:]
    ) or any(source is None and not missing_map(socket) for socket, source in zip(sockets, sources))
    sockets = (occlusion_input(tree, create=True), *sockets[1:])
    if incompatible:
        # Preserve glTF's separate occlusion UVs and source graph if a faithful merge needs a bake.
        print(f"CONVERT_WARNING {material.name}: ORM inputs use different UVs, samplers, or procedural nodes")
        for socket, source in zip(sockets, sources):
            if source is not None:
                node, channel = source
                node.image = textures.prepared(node.image, "Non-Color")
                if missing_map(socket) and channel is None:
                    tree.links.new(node.outputs["Color"], socket)
                elif missing_map(socket):
                    separate = tree.nodes.new("ShaderNodeSeparateColor")
                    tree.links.new(node.outputs["Color"], separate.inputs["Color"])
                    tree.links.new(separate.outputs[channel], socket)
        return

    # Reuse an already packed image without an extra pixel conversion.
    if all(source and source[0].image == reference.image and source[1] == index
           for index, source in enumerate(sources)):
        image = textures.prepared(reference.image, "Non-Color")
    else:
        width = max(node.image.size[0] for node in bound)
        height = max(node.image.size[1] for node in bound)
        scale = min(1, textures.limit / max(width, height))
        size = (max(1, round(width * scale)), max(1, round(height * scale)))
        pixels = np.ones((size[1], size[0], 4), dtype=np.float32)
        defaults = (1, sockets[1].default_value, sockets[2].default_value)
        for index, (source, default) in enumerate(zip(sources, defaults)):
            if source is None:
                pixels[:, :, index] = default
            else:
                node, channel = source
                values = read_pixels(node.image, "Non-Color", size)
                pixels[:, :, index] = values[:, :, 0 if channel is None else channel]
        image = pixel_image(material.name + "_ORM", pixels, "Non-Color")
    bind_orm(tree, texture_node(tree, image, reference), sockets)


def prepare_material(material, textures):
    shader = principled(material)
    tree = material.node_tree
    inputs = shader.inputs
    for node in tree.nodes:
        if node.type == "TEX_IMAGE":
            textures.recover(node)
    forced_ior = class_defaults(material, inputs, textures.usd_path.stem)

    names = [Path(node.image.filepath).name or node.image.name for node in tree.nodes if node.type == "TEX_IMAGE" and node.image]
    bindings = (("albedo", "Base Color", "sRGB"), ("normal", "Normal", "Non-Color"),
                ("emissive", "Emission Color", "sRGB"))
    color_nodes = upstream_images(inputs["Base Color"]) | upstream_images(inputs["Emission Color"])
    normal_socket = inputs["Normal"]
    if (normal := image_channel(normal_socket)) and normal[0] in color_nodes:
        node = texture_node(tree, normal[0].image, normal[0])
        destination = linked_output(normal_socket).node
        if destination.type == "NORMAL_MAP":
            tree.links.new(node.outputs["Color"], destination.inputs["Color"])
        else:
            plug_map(tree, node, normal_socket, "normal")

    reference = next((source[0] for _, name, _ in bindings if (source := image_channel(inputs[name]))), None)
    for role, name, color_space in bindings:
        socket = inputs[name]
        source = image_channel(socket)
        if source is None and missing_map(socket):
            image = textures.find(material, role, names)
            if image is not None:
                node = texture_node(tree, image, reference)
                plug_map(tree, node, socket, role)
                source = (node, None)
        image_nodes = {source[0]} if source else upstream_images(socket)
        for node in image_nodes:
            if node.image is None or not node.image.size[0]:
                continue
            node.image = textures.prepared(node.image, color_space, normal=role == "normal")
            if role == "emissive" and inputs["Emission Strength"].default_value == 0:
                set_unlinked(inputs, "Emission Strength", 1)
            if role == "normal" and source is not None and linked_output(socket).node.type == "TEX_IMAGE":
                plug_map(tree, node, socket, role)
            reference = reference or node

    prepare_orm(material, inputs, textures, names, reference)
    return 1.376 if forced_ior else float(inputs["IOR"].default_value)


def mesh_bounds(rotation):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    lower = np.full(3, np.inf)
    upper = np.full(3, -np.inf)
    for instance in depsgraph.object_instances:
        if instance.object.type != "MESH" or not instance.object.data.vertices:
            continue
        matrix = np.asarray(rotation @ instance.matrix_world, dtype=np.float32)
        vertices = instance.object.data.vertices
        positions = np.empty((len(vertices), 3), dtype=np.float32)
        vertices.foreach_get("co", positions.reshape(-1))
        points = positions @ matrix[:3, :3].T + matrix[:3, 3]
        lower = np.minimum(lower, points.min(axis=0))
        upper = np.maximum(upper, points.max(axis=0))
    if not np.isfinite(lower).all() or not np.isfinite(upper).all():
        raise RuntimeError("USD scene has no mesh geometry")
    return Vector(lower), Vector(upper)


def normalize_scene(target_size, rotate_y):
    # Blender Z-up rotates into glTF +Y. Keep skin and animation transforms below one parent.
    rotation = Matrix.Rotation(math.radians((rotate_y or 0) % 360), 4, "Z")
    lower, upper = mesh_bounds(rotation)
    size = upper - lower
    if target_size is None and rotate_y is None:
        return list(size)
    if target_size is not None and max(size) == 0:
        raise RuntimeError("Cannot scale a zero-size mesh")
    scale = target_size / max(size) if target_size is not None else 1
    if target_size is not None:
        center = (lower + upper) * 0.5
        center.z = lower.z
        offset = -center * scale
    else:
        original_min, original_max = mesh_bounds(Matrix.Identity(4))
        pivot = (original_min + original_max) * 0.5
        offset = pivot - rotation @ pivot

    scene = bpy.context.scene
    roots = [obj for obj in scene.objects if obj.parent is None]
    wrapper = bpy.data.objects.new("USD export transform", None)
    scene.collection.objects.link(wrapper)
    for obj in roots:
        obj.parent = wrapper
    wrapper.matrix_world = Matrix.Translation(offset) @ rotation @ Matrix.Scale(scale, 4)
    bpy.context.view_layer.update()
    return list(size * scale)


def read_and_enforce_ior(path, iors):
    # Blender only exports IOR beside specular, transmission, or volume. glTF allows it alone.
    with path.open("rb") as stream:
        magic, version, _ = struct.unpack("<4sII", stream.read(12))
        length, chunk_type = struct.unpack("<I4s", stream.read(8))
        if magic != b"glTF" or version != 2 or chunk_type != b"JSON":
            raise RuntimeError("Blender did not write a glTF 2.0 binary")
        data = json.loads(stream.read(length))
        extension = "KHR_materials_ior"
        changed = False
        for material in data.get("materials", []):
            ior = iors.get(material.get("name"), 1.5)
            if not math.isclose(ior, 1.5):
                material.setdefault("extensions", {})[extension] = {"ior": ior}
                changed = True
        if changed:
            used = data.setdefault("extensionsUsed", [])
            if extension not in used:
                used.append(extension)
            binary_chunks = stream.read()
    if changed:
        encoded = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        encoded += b" " * (-len(encoded) % 4)
        with path.open("wb") as stream:
            stream.write(struct.pack("<4sIII4s", magic, version, 20 + len(encoded) + len(binary_chunks), len(encoded), b"JSON"))
            stream.write(encoded)
            stream.write(binary_chunks)
    return data


def main():
    args = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    run_operator(bpy.ops.wm.usd_import, filepath=str(args.input), import_materials=True,
                 import_textures_mode="IMPORT_PACK", set_frame_range=False)
    dimensions = normalize_scene(args.target_size, args.rotate_y)
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    fallback = None
    for obj in meshes:
        materials = obj.data.materials
        if not materials or any(material is None for material in materials):
            if fallback is None:
                fallback = bpy.data.materials.new("Default PBR")
            if not materials:
                materials.append(fallback)
            for index, material in enumerate(materials):
                if material is None:
                    materials[index] = fallback
    materials = {slot.material for obj in meshes for slot in obj.material_slots if slot.material is not None}
    textures = TextureSources(args.texture_dir, args.input, args.max_tex, len(materials) == 1)
    iors = {material.name: prepare_material(material, textures) for material in sorted(materials, key=lambda m: m.name)}
    run_operator(bpy.ops.export_scene.gltf, filepath=str(args.output), export_format="GLB", export_texcoords=True,
                 export_normals=True, export_tangents=True, export_materials="EXPORT", export_yup=True,
                 export_apply=False, export_skins=True, export_morph=True, export_extras=True,
                 export_image_format="AUTO")
    data = read_and_enforce_ior(args.output, iors)
    channels = {key: 0 for key in ("baseColorTexture", "normalTexture", "metallicRoughnessTexture",
                                    "occlusionTexture", "emissiveTexture", "emissiveFactor")}
    for material in data.get("materials", []):
        for key in channels:
            channels[key] += key in material or key in material.get("pbrMetallicRoughness", {})
    summary = {"output": str(args.output), "bytes": args.output.stat().st_size, "meshes": len(data.get("meshes", [])),
               "materials": len(data.get("materials", [])), "skins": len(data.get("skins", [])),
               "images": len(data.get("images", [])), "embeddedImages": sum("bufferView" in image for image in data.get("images", [])),
               "blenderDimensions": dimensions, "channels": channels, "extensions": data.get("extensionsUsed", []),
               "flippedNormals": textures.flipped, "resizedImages": textures.resized}
    print("CONVERT_OK " + json.dumps(summary, separators=(",", ":")))


if __name__ == "__main__":
    main()
