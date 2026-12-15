# Separate luminous apertures from painted engine casings

On [sheet 10](../../evidence/sheets-2026-12/ships.jpg), check the Arquitens stern and the Lucrehulk’s lights under the fixed sun. Whole cylinders turn white and lose their surface detail. The two models have base colour on materials named for the engines. Check the name match in galaxy/models.js and shipLook.js that treats an engine material as a lamp. Compare against the source maps, limit emission to the intended luminous regions and repeat the same angles on Low and Ultra.

The Venator and MC80 show the same issue before the desktop refit. Their skirts and housings go white on the underside at an emission strength of 3.2 without a mask. Check the three angles again when the new models are served.
