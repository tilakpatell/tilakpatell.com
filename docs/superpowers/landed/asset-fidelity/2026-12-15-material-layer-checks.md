# Check the coordinates a material reads on every primitive

The [audit](../../evidence/material-layers/audit.md) found a colour map with no coordinates on one primitive of each of two cuts and a separate model with two unbound layers. The model check now refuses a missing UV set or required vertex colour, even if another primitive using the material has it. The [tool](../../evidence/material-layers/README.md) compares the layers a source names with the bindings in a served file.
