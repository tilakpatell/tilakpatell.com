import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, ShaderChunk, ShaderLib } from 'three';
import { OWN_PROBE_KEY, ownProbeOn, ownProbeShader, teachOwnProbe } from './ownProbe';
import { finishShader } from './finish';

const standard = () => ({ vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader });
const sh = (k) => Array.from({ length: 9 }, (_, i) => [k + i, k + i + 0.5, k + i + 0.25]);

describe("a capital ship's own light probe, worked out at its own centre", () => {
  it("wraps the probe's lookup after three declares it, and reads the ship's own nine numbers when they're set", () => {
    const { fragmentShader: fs, swapped } = ownProbeShader(standard());
    expect(swapped).toBe(true);
    expect(fs.indexOf('#define getLightProbeIrradiance( probe, n ) slOwnProbeIrradiance( probe, n )')).toBeGreaterThan(fs.indexOf('#include <lights_pars_begin>'));
    expect(fs).toContain('uSlOwn > 0.5 ? getLightProbeIrradiance( uSlOwnSH, n ) : getLightProbeIrradiance( probe, n )');
    // (three's chunk stays an include: the space light's finish expands it for its traced shadow)
    expect(fs).toContain('#include <lights_fragment_begin>');
  });

  it("composes with the space light's finish in either order", () => {
    for (const order of ['own first', 'finish first']) {
      const own = (s) => ({ ...s, fragmentShader: ownProbeShader(s).fragmentShader });
      const finish = (s) => {
        const out = finishShader(s, ShaderChunk);
        expect(out.swapped.traced, order).toBe(true);
        return { vertexShader: out.vertexShader, fragmentShader: out.fragmentShader };
      };
      const done = order === 'own first' ? finish(own(standard())) : own(finish(standard()));
      expect(done.fragmentShader, order).toContain('slOwnProbeIrradiance');
      expect(done.fragmentShader, order).toContain('uSlTrace');
    }
  });

  it('teaches a lit material once, with a program of its own, and leaves an unlit one alone', () => {
    const m = new MeshStandardMaterial();
    const before = vi.fn();
    m.onBeforeCompile = before;
    expect(teachOwnProbe(m)).toBe(true);
    expect(teachOwnProbe(m)).toBe(false);
    expect(m.customProgramCacheKey()).toContain(OWN_PROBE_KEY);
    const s = { uniforms: {}, ...standard() };
    m.onBeforeCompile(s, null);
    expect(before).toHaveBeenCalled();
    expect(s.uniforms.uSlOwn.value).toBe(0);
    expect(s.uniforms.uSlOwnSH.value).toHaveLength(9);
    expect(teachOwnProbe({ isMeshBasicMaterial: true, userData: {} })).toBe(false);
  });

  it('sets each copy’s own light as it is drawn, though the copies share one material', () => {
    const material = new MeshStandardMaterial();
    const ships = [new Group(), new Group()];
    const meshes = ships.map((g) => {
      const mesh = new Mesh(new BoxGeometry(), material);
      g.add(mesh);
      return mesh;
    });
    const light = new Map([[ships[0], sh(1)], [ships[1], sh(10)]]);
    const taught = ships.map((g) => ownProbeOn(g, (root) => light.get(root)));
    expect(taught).toEqual([1, 1]);
    const { uSlOwn, uSlOwnSH } = material.userData.ownProbe;
    for (const [i, mesh] of meshes.entries()) {
      material.uniformsNeedUpdate = false;
      mesh.onBeforeRender(null, null, null, mesh.geometry, material, null);
      expect(uSlOwn.value).toBe(1);
      expect(uSlOwnSH.value[0].toArray()).toEqual(light.get(ships[i])[0]);
      expect(uSlOwnSH.value[8].toArray()).toEqual(light.get(ships[i])[8]);
      expect(material.uniformsNeedUpdate).toBe(true); // (the same program and material: three uploads only when told)
    }
  });

  it("falls back to the scene's probe where the ship has no light of its own (indoors, or none worked out)", () => {
    const g = new Group();
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    g.add(mesh);
    ownProbeOn(g, () => null);
    mesh.onBeforeRender(null, null, null, mesh.geometry, mesh.material, null);
    expect(mesh.material.userData.ownProbe.uSlOwn.value).toBe(0);
  });

  it('keeps a hook the mesh had before, and is put on once', () => {
    const g = new Group();
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const before = vi.fn();
    mesh.onBeforeRender = before;
    g.add(mesh);
    expect(ownProbeOn(g, () => sh(0))).toBe(1);
    expect(ownProbeOn(g, () => sh(0))).toBe(0);
    mesh.onBeforeRender(null, null, null, mesh.geometry, mesh.material, null);
    expect(before).toHaveBeenCalledTimes(1);
  });
});
