import { keepKnownSorts } from "../knownSorts";

const fields = [
  { name: "Name", hqlName: "name" },
  { name: "Organization", hqlName: "organization" },
];

describe("keepKnownSorts", () => {
  it("keeps the sorts of the columns that exist", () => {
    const sorts = [{ id: "Name", desc: false }];

    expect(keepKnownSorts(sorts, fields)).toEqual(sorts);
  });

  it("drops a sort saved with the name of the column in another language", () => {
    expect(keepKnownSorts([{ id: "Button Name", desc: false }], fields)).toEqual([]);
  });

  it("keeps the sorts that are already a property of the datasource", () => {
    const sorts = [
      { id: "_identifier", desc: false },
      { id: "businessPartner$_identifier", desc: true },
      { id: "name", desc: false },
    ];

    expect(keepKnownSorts(sorts, fields)).toEqual(sorts);
  });

  it("keeps the order of the sorts that remain", () => {
    const result = keepKnownSorts(
      [
        { id: "Organization", desc: true },
        { id: "Nombre del botón", desc: false },
        { id: "Name", desc: false },
      ],
      fields
    );

    expect(result.map((sort) => sort.id)).toEqual(["Organization", "Name"]);
  });
});
