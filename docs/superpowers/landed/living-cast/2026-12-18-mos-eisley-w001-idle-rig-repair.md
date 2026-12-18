# Mos Eisley idle rig repair for W001 r001

**Mos Eisley idle rig repair for W001 r001** (2026-12-18, `claude/tatooine-life`). The [desktop contact check](../../../architecture/tatooine.md#the-world) found that Town Life replaced the source skeleton-root type on 238 instances and omitted source scale on 126 of them. A private fallback restores skinning and applies the inherited scale once. It preserves every source reference, instance, position and heading.

The versioned override is `renders/2026-12-18-life-W001/contacts-v001/life-r001-rigs.usda` in the Tatooine master. Apply it once over the pinned r001 regional composition and remove it when Town's producer fix lands. Its verifier checks exact input hashes before evaluation and again before publication. It refuses to replace an existing artifact with different bytes. The layer and receipt are written separately.

At 120 Hz over F1–25, the three posed idle probes measured lowest mesh clearance of +9.716 to +9.774 mm (Gonk), −5.125 mm (Treadwell) and −14.140 to −14.023 mm (scurrier) against the authored ground. All probes were outside the first 110 m of the street camera's frustum. Gait, wheel roll, loaded contacts, shader displacement and appearance remain unverified.
