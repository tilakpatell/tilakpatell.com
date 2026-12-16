# Real ship interiors: sizes, fittings and finishes

What the walked ships' rooms are sized and finished from, so a room is never invented: real crewed vehicles' measured spaces, their fittings and the physical values of their materials. Written for the ship-rooms lane (`src/components/universe/aboard/rooms/`) after the owner's words of 2026-12-16: "Makes sure the rooms are accurate to the inside of the ship do research" and "dont just make a random ass room". A room's footprint and decks come from the site's own true-size hull (`src/data/hulls.js`; the Falcon's `inHull`, tested); what fills it comes from here. No film or game set is a source. "Not found" means no public source gave it.

## Passageways, hatches, headroom

| item | value | source |
| --- | --- | --- |
| ISS Destiny lab | 8.5 m long, 4.3 m diameter, 24 racks, six to a wall; one window 50.9 cm | NASA ISS reference guide, https://nss.org/wp-content/uploads/2017/07/ISS-International-Space-Station-03-Elements.pdf |
| ISS Nodes 2 and 3 | 6.1 m long, 4.3 m diameter, 8 racks | same |
| Hatch between modules (CBM) | 50 in (1.27 m) wide, square with cut corners; PMA hatches 30 in | same; https://en.wikipedia.org/wiki/Destiny_(ISS_module) |
| Vestibule between modules | about 0.4 m long, 1.8 m across | https://en.wikipedia.org/wiki/Common_Berthing_Mechanism |
| ISS standard rack | about 2.0 × 1.05 × 0.84 m deep | https://en.wikipedia.org/wiki/International_Standard_Payload_Rack |
| Navy quick-acting watertight door | 26 × 66 in clear (0.66 × 1.68 m) | MIL-PRF-32482, https://marinehardwarehullitems.emilspec.com/MIL-PRF-0032482/MIL-PRF-003248200003.html |
| Navy deck scuttles | 18 in (and 21, 25 in) round | https://www.wbparts.com/rfq/2040-00-725-4515.html |
| Ship stairs | 50 to 70°, tread at least 18 in, headroom at least 6 ft 8 in (OSHA) | https://www.ecfr.gov/current/title-29/subtitle-B/chapter-XVII/part-1910/subpart-D/section-1910.25 |
| Crew headroom, merchant ships | at least 2.03 m (MLC 2006) | https://www.gov.uk/government/publications/msn-1844-m-amendment-1-mlc-2006-crew-accommodation/msn-1844-m-amendment-1-maritime-labour-convention-2006-crew-accommodation |
| Submarine passageway width, overhead, hatch | not found (restricted drawings) | |

## Holds

| item | value | source |
| --- | --- | --- |
| C-130 hold | 12.5 m long, 3.12 m wide, 2.74 m high | USAF fact sheet, https://www.af.mil/About-Us/Fact-Sheets/Display/Article/1555054/c-130-hercules/ |
| C-17 hold | about 26.8 m long, 5.5 m wide, 3.76 m high; logistics and aerial-delivery rails | https://pbase.com/image/84582134 |
| Tie-down provisions (vehicles carried) | at least 20 in apart for 10,000 lb | MIL-STD-209, https://vehicularfurnitureaccessories.emilspec.com/MIL-STD-209/page27.html |
| Floor ring grid, sidewall padding, hold lamps | not found | |

## Crew spaces

| item | value | source |
| --- | --- | --- |
| Submarine bunk | about 1.83 × 0.91 m, 0.61 m tall, a 4 in tray under, lockers on the wall | PBS NOVA, https://www.pbs.org/wgbh/nova/subsecrets/spriberlortber.html |
| Merchant-ship berth | at least 1.98 × 0.80 m inside | https://www.boatinternational.com/yachts/luxury-yacht-advice/maritime-labour-convention-2006-mandatory-standards-table--593 |
| Ship handrail | 35 in, tending to 36 to 37 in | ABS, designing means of access |

## Fittings and light

| item | value | source |
| --- | --- | --- |
| Pipe colours (ISO 14726) | fresh water blue, fuel brown, sea water green, oils orange, fire red, steam silver, waste black, non-flammable gas grey, flammable gas yellow, air white, vents maroon, acids violet; a second band names the fluid (potable water blue-green-blue) | https://law.resource.org/pub/us/cfr/ibr/inc/iso/iso.14726.2008.pdf |
| Frame spacing | 21 in on WWII US destroyers | https://navsource.org/archives/05/interior.htm |
| ISS lamps | LED, with a 6,500 K setting (the old fluorescent GLAs replaced) | https://ntrs.nasa.gov/citations/20160005080 |
| Accessways and stairs | 30 fc (about 320 lux) | OSHA shipyard lighting, https://www.osha.gov/etools/shipyard/general-requirements/working-conditions/lighting |
| Night lighting | red, at very low levels (a 1960 Navy survey) | DTIC AD0639174 (not confirmed) |

## The RV's coach: a 1987 Fleetwood Bounder 27 EB

| item | value |
| --- | --- |
| Overall | 27 ft 9 in long, 96 in wide, 10 ft 11 in high with the air conditioner |
| Inside | 78 in (1.98 m) high, 90.5 in (2.30 m) wide |
| Finishes | wall-to-wall carpet, velvet fabrics, woven wood shades, rounded-corner cabinets with recessed hardware, a convertible dinette, moulded tub and shower, vinyl floor |
| Lamps | 12 V incandescent (type 1076 bulbs) |
| Dinette, galley counter, door sizes | not found |

Source: the 1987 owner's manual's specification page, https://www.fleetwoodrv.com/wp-content/uploads/2021/05/bounder-1987.pdf

## Materials (linear)

| material | value | source |
| --- | --- | --- |
| Aluminium (metal tint) | 0.916, 0.923, 0.924 | https://api.physicallybased.info/materials |
| Stainless steel (metal tint) | 0.669, 0.639, 0.598 | same |
| Iron | 0.530, 0.513, 0.494 | same |
| Black car paint | 0.10 | same |
| Tyre rubber | 0.023, roughness 0.7 | same |
| Rough black rubber | about 0.03 | Unity, dark dielectric materials |
| Painted non-metal | 0.2 to 0.8 believable | Unity, making believable visuals |

`aboard/rooms/finish.js`'s `ALBEDO_FLOOR` (0.035) sits at rough black rubber, the darkest a room's finish is drawn.
