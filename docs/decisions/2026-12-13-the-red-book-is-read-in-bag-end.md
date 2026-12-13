# The Red Book is read in Bag End, in the walked Hobbiton, and is bound as a real book

## Context

The owner, 2026-12-13: “I want the red book and interior to be amazing and part of the 3d world itself with hobbiton. Make it so its integrated”, and before it “Improve the red book the actual book itself … Make it in depth”. [Middle-earth lands in Hobbiton](2026-12-12-middle-earth-lands-in-hobbiton.md) put the book on Bag End’s table, but reading it jumped to another page, the study at `/middle-earth`. The long version is [the design](../superpowers/specs/2026-12-13-the-red-book-in-bag-end-design.md).

Three ways were weighed: keep the study page and make the jump look seamless (still a page you are sent to); bring the whole study module into the Shire as a second world on the same canvas (two scenes, two cameras, a hand-over between modules); or take the book’s playing out of the study into a reader any scene can hold, and build Bag End’s rooms in Hobbiton round it.

## Decision

The third. The book is read where it lies, on Bilbo’s desk in Bag End in Hobbiton’s own scene, through a reader (`redbook/reader.js`) that the study page also holds while it lasts. `/middle-earth` then opens Hobbiton at that desk, and `?page=` still names a page. The book itself is bound from pure, proved numbers (`redbook/binding.js`): a block shared between the halves by how far you have read, pages curving into the gutter, a round spine with raised bands, tooled and gilt boards whose gold is metal, headbands and a ribbon.

## Consequences

- One book in the code, drawn once (`redbook/book3d.js`), wherever it is read.
- Hobbiton’s scene carries the reader’s few point lights and the book’s spreads when you sit at the desk; they are made when you go in and let go when you leave Bag End, and the frame’s budget is measured in each lane.
- The study’s rich room is rebuilt as Bag End’s rooms in Hobbiton, reusing its painted canvases; the study page goes once nothing needs it.
- The book costs more than the slabs it replaced: in the study, open at its first page, 106 calls and 55,579 triangles where it was 97 and 47,969.

## Revisit when

A tablet cannot hold Hobbiton and the open book in one frame at its tier, or the owner wants the study kept as a place of its own.
