function slug(name) {
  return name
    .toLowerCase()
    .replaceAll("æ", "ae")
    .replaceAll("ø", "oe")
    .replaceAll("å", "aa")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function row(name, kind, extra = {}) {
  return { id: slug(name), name, kind, ...extra };
}

const PERFECTWASTE = [
  ["Allerød", 201],
  ["Ballerup", 151],
  ["Faxe", 320],
  ["Frederiksberg", 147],
  ["Frederikssund", 250],
  ["Gladsaxe", 159],
  ["Greve", 253],
  ["Gribskov", 270],
  ["Guldborgsund", 376],
  ["Halsnæs", 260],
  ["Helsingør", 217],
  ["Hillerød", 219],
  ["Horsens", 615],
  ["Hvidovre", 167],
  ["Høje-Taastrup", 169],
  ["Hørsholm", 223],
  ["Kalundborg", 326],
  ["Køge", 259],
  ["Lejre", 350],
  ["Lolland", 360],
  ["Lyngby-Taarbæk", 173],
  ["Næstved", 370],
  ["Odsherred", 306],
  ["Ringkøbing-Skjern", 760],
  ["Roskilde", 265],
  ["Rudersdal", 230],
  ["Slagelse", 330],
  ["Solrød", 269],
  ["Stevns", 336],
  ["Tårnby", 185],
  ["Vejen", 575],
].map(([name, code]) => row(name, "perfectwaste", { code }));

const AFFALDONLINE = [
  ["Assens", "afd912a2-44b3-402f-9e13-5aeb701ce143"],
  ["Favrskov", "dffcc5b6-b9ee-478d-82e2-030123485f7e"],
  ["Faaborg-Midtfyn", "ceca5978-6380-4ff8-ac28-9b6505457da8"],
  ["Holbæk", "017efd06-ac42-4b36-8a70-ab309162e988"],
  ["Langeland", "be8a9420-a9ae-42e6-83f2-eda5ec3fa29f"],
  ["Morsø", "0199b7d2-bbae-46a5-a726-293c9236f4e5"],
  ["Rebild", "cb3ddc8c-900a-43ce-ac88-ec7587db4db3"],
  ["Vejle", "209cb669-e2e8-4c9b-8048-8287db51a61e"],
  ["Viborg", "4EBB900C-088E-475F-83ED-B087F4AD07BA"],
  ["Ærø", "db765a2f-3f50-4abd-a738-3825813fedcb"],
].map(([name, client]) => row(name, "affaldonline", { client }));

const NOMI4S = "https://renomatic.nomi4s.dk/app/appservice/";

const OPENEXP = [
  row("Holstebro", "openexp", { host: NOMI4S, code: 661 }),
  row("Lemvig", "openexp", { host: NOMI4S, code: 665 }),
  row("Nordfyns", "openexp", {
    host: "https://reno.nordfynskommune.dk/app/AppService/AppService/",
    code: 480,
  }),
  row("Skive", "openexp", { host: NOMI4S, code: 779 }),
  row("Struer", "openexp", { host: NOMI4S, code: 671 }),
];

const OPENEXPLIVE = [
  row("Fredericia", "openexplive", { mid: "3", token: "aht29il8uv3b3nad" }),
  row("Thisted", "openexplive", { mid: "5", token: "6i3PjofTZ37jg0DC" }),
];

const AFFALDSPORTAL = [
  ["Aabenraa", 580],
  ["Aalborg", 851],
  ["Billund", 530],
  ["Bornholm", 400],
  ["Brøndby", 153],
  ["Brønderslev", 810],
  ["Dragør", 155],
  ["Egedal", 240],
  ["Esbjerg", 561],
  ["Fredensborg", 210],
  ["Gentofte", 157],
  ["Glostrup", 161],
  ["Hjørring", 860],
  ["Jammerbugt", 849],
  ["Kerteminde", 440],
  ["Mariagerfjord", 846],
  ["Randers", 730],
  ["Rødovre", 175],
  ["Samsø", 741],
  ["Svendborg", 479],
  ["Sønderborg", 540],
  ["Varde", 573],
  ["Vordingborg", 390],
].map(([name, code]) => row(name, "affaldsportal", { code }));

const SINGLE = [
  { id: "ikast-brande", name: "Ikast-Brande", kind: "renomatic-ib" },
  row("København", "kk"),
  row("Norddjurs", "renodjurs", { code: 707 }),
  row("Syddjurs", "renodjurs", { code: 706 }),
  row("Odder", "renosyd", { code: 727 }),
  row("Skanderborg", "renosyd", { code: 746 }),
];

export const kommuner = [
  ...PERFECTWASTE,
  ...AFFALDONLINE,
  ...OPENEXP,
  ...OPENEXPLIVE,
  ...AFFALDSPORTAL,
  ...SINGLE,
].sort((a, b) => a.name.localeCompare(b.name, "da"));

export function findKommune(id) {
  return kommuner.find((k) => k.id === id) ?? null;
}
