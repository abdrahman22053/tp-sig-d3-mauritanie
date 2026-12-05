// Partie 1 : Ma carte des opportunités (tâches 1.2 à 1.6).
// Indicateur choisi : taux_chomage_14_64 (taux de chômage des 14-64 ans, en % des actifs, RGPH 2023).
// Justification : un taux rapporte les chômeurs aux actifs de chaque wilaya, évitant l'effet de taille
// démographique des nombres absolus et permettant de comparer la tension sur le marché du travail entre wilayas.

const fr = d3.formatLocale({
  decimal: ",",
  thousands: "\u202f",
  grouping: [3],
  currency: ["", " €"]
});
const fmtInt = fr.format(",.0f");
const fmt1 = fr.format(".1f");
const fmt2 = fr.format(".2f");

let lignes, geoBrut, points, correspondance;
try {
  [lignes, geoBrut, points, correspondance] = await Promise.all([
    d3.csv("../data/dataset.csv", d3.autoType),
    d3.json("../data/geographic_data.geojson"),
    d3.json("../data/etablissements_enseignement_osm.geojson"),
    d3.csv("table_correspondance.csv")
  ]);
} catch (err) {
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  boite.textContent = "Données introuvables : ouvrez la page avec un serveur local depuis la racine du TP. Détail : " + err.message;
  throw err;
}

console.log("Le kit fonctionne :", lignes.length, "lignes,", geoBrut.features.length, "polygones,", points.features.length, "points.");

// --- Tâche 1.2 : Diagnostic et jointure attributaire ---
const nomsGeo = new Set(geoBrut.features.map(f => f.properties.adm1_name));
const clesTableauBrutes = new Set(lignes.map(d => d.wilaya));
const sansPolygoneBrut = [...clesTableauBrutes].filter(k => !nomsGeo.has(k));
const sansLigneBrut = [...nomsGeo].filter(k => !clesTableauBrutes.has(k));
console.log("Diagnostic brut avant correspondance :");
console.log("  Clés du tableau sans polygone :", sansPolygoneBrut);
console.log("  Polygones sans ligne :", sansLigneBrut);

// Application de la table de correspondance (sans modifier data/dataset.csv)
const mapCorresp = new Map(correspondance.map(d => [d.nom_source, d.nom_geo]));
const ligneNationale = lignes.find(d => d.wilaya === "Total");
const lignesWilayas = lignes.filter(d => d.wilaya !== "Total"); // Total est national, pas une wilaya

const indexDonnees = new Map();
const doublons = [];
for (const d of lignesWilayas) {
  const nomGeo = mapCorresp.get(d.wilaya) ?? d.wilaya;
  if (indexDonnees.has(nomGeo)) doublons.push(nomGeo);
  indexDonnees.set(nomGeo, { ...d, nom_geo: nomGeo });
}

// --- Tâche 1.3 : Rembobinage pour d3-geo et jointure spatiale ---
const geo = rembobinerPourD3(geoBrut);
const aireMax = d3.max(geo.features, f => d3.geoArea(f));
console.log("Contrôle rembobinage — aire max en stéradians :", aireMax.toFixed(6), "(attendu < 0,1)");

// Jointure à gauche : 15 polygones à gauche
const wilayas = geo.features.map(f => {
  const nom = f.properties.adm1_name;
  const donnees = indexDonnees.get(nom) ?? null;
  return {
    feature: f,
    pcode: f.properties.adm1_pcode,
    nom,
    area_sqkm: f.properties.area_sqkm,
    donnees,
    osm_total: 0,
    osm_universites: 0
  };
});

const sansDonnee = wilayas.filter(w => w.donnees === null).map(w => w.nom);
const jointureInterneCount = wilayas.filter(w => w.donnees !== null).length;
console.log(`Validation jointure attributaire : gauche=${wilayas.length}, interne=${jointureInterneCount}, sansDonnee=${sansDonnee.length}, doublons=${doublons.length}`);
if (sansDonnee.length > 0 || doublons.length > 0) {
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  boite.textContent = `Erreur de jointure : ${sansDonnee.length} wilaya(s) sans donnée (${sansDonnee.join(", ")}), ${doublons.length} doublon(s).`;
}

// Comptage spatial des établissements OSM avec d3.geoContains
let horsWilaya = 0;
for (const pt of points.features) {
  const coords = pt.geometry.coordinates;
  const cible = wilayas.find(w => d3.geoContains(w.feature, coords));
  if (!cible) {
    horsWilaya++;
  } else {
    cible.osm_total++;
    if (pt.properties.amenity === "university") {
      cible.osm_universites++;
    }
  }
}
const sommeOsm = d3.sum(wilayas, w => w.osm_total);
console.log(`Jointure spatiale OSM : ${sommeOsm} dans les wilayas + ${horsWilaya} hors wilaya = ${sommeOsm + horsWilaya} (attendu : 656)`);
console.table(wilayas.map(w => ({
  wilaya: w.nom,
  etablissements_osm: w.osm_total,
  universites_osm: w.osm_universites
})));

// --- Tâche 1.4 : Calcul des 4 mesures et vérification ---
for (const w of wilayas) {
  const d = w.donnees;
  w.nb_chomeurs = d.actifs_14_64 - d.occupes_14_64;
  w.part_emplois_pays = (100 * d.occupes_14_64) / ligneNationale.occupes_14_64;
  w.emplois_pour_1000 = (1000 * d.occupes_14_64) / d.pop_14_64;
  w.densite_pop = d.population / w.area_sqkm;
  w.taux_chomage_recalcule = (100 * w.nb_chomeurs) / d.actifs_14_64;
  w.indicateur = d.taux_chomage_14_64;
}

console.log("Comparaison des 4 mesures (Nouakchott Sud vs Hodh Chargui) :");
console.table(
  wilayas
    .filter(w => w.nom === "Nouakchott Sud" || w.nom === "Hodh Chargui")
    .map(w => ({
      wilaya: w.nom,
      chomeurs_abs: Math.round(w.nb_chomeurs),
      part_emplois_pct: +w.part_emplois_pays.toFixed(2),
      emplois_1000: +w.emplois_pour_1000.toFixed(1),
      densite_hab_km2: +w.densite_pop.toFixed(1),
      taux_chomage_csv: w.donnees.taux_chomage_14_64,
      taux_chomage_recalcule: +w.taux_chomage_recalcule.toFixed(2)
    }))
);

// --- Tâche 1.5 : Classifications (Jenks, Quantiles, Intervalles égaux) ---
const k = 5;
const couleurs = d3.schemeBlues[k];
const valeurs = wilayas.map(w => w.indicateur);
const [minVal, maxVal] = d3.extent(valeurs);

const seuilsJenksArr = seuilsJenks(valeurs, k);
const echelleJenks = d3.scaleThreshold().domain(seuilsJenksArr).range(couleurs);
const echelleQuantile = d3.scaleQuantile().domain(valeurs).range(couleurs);
const echelleQuantize = d3.scaleQuantize().domain([minVal, maxVal]).range(couleurs);

const methodes = {
  jenks: {
    nom: "Ruptures naturelles de Jenks",
    echelle: echelleJenks,
    seuils: seuilsJenksArr,
    description: "Minimise la variance intra-classe (isole mieux les groupes réels)."
  },
  quantile: {
    nom: "Quantiles",
    echelle: echelleQuantile,
    seuils: echelleQuantile.quantiles(),
    description: "Place 3 wilayas exactement dans chacune des 5 classes."
  },
  quantize: {
    nom: "Intervalles égaux",
    echelle: echelleQuantize,
    seuils: echelleQuantize.thresholds(),
    description: "Découpe l'étendue [18,1 % ; 37,8 %] en 5 tranches de largeur égale (~3,95 pts)."
  }
};

for (const [cle, m] of Object.entries(methodes)) {
  const comptes = new Array(k).fill(0);
  for (const v of valeurs) {
    const idx = couleurs.indexOf(m.echelle(v));
    if (idx >= 0) comptes[idx]++;
  }
  console.log(`Classification [${cle}] — seuils :`, m.seuils.map(s => +s.toFixed(2)), "— effectifs par classe :", comptes);
}

// --- Tâche 1.6 : Composition de la carte (Equal Earth + carton Nouakchott) ---
const L = 860, H = 580;
const svg = d3.select("#carte")
  .append("svg")
  .attr("viewBox", `0 0 ${L} ${H}`)
  .attr("role", "img")
  .attr("aria-label", "Carte choroplèthe du taux de chômage des 14-64 ans par wilaya en Mauritanie en 2023");

// Projection principale à aires égales (zone droite du SVG pour laisser place au carton à gauche)
const geoCollection = { type: "FeatureCollection", features: wilayas.map(w => w.feature) };
const projection = d3.geoEqualEarth().fitExtent([[235, 16], [L - 16, H - 20]], geoCollection);
const chemin = d3.geoPath(projection);

// Carton Nouakchott (3 wilayas de la capitale)
const nomsNouakchott = new Set(["Nouakchott Ouest", "Nouakchott Nord", "Nouakchott Sud"]);
const featuresNkc = wilayas.filter(w => nomsNouakchott.has(w.nom)).map(w => w.feature);
const zoomNkc = { type: "FeatureCollection", features: featuresNkc };
const projCarton = d3.geoEqualEarth().fitExtent([[24, 52], [206, 232]], zoomNkc);
const cheminCarton = d3.geoPath(projCarton);

// Cadre du carton
const groupeCartonCadre = svg.append("g").attr("class", "carton-cadre");
groupeCartonCadre.append("rect")
  .attr("x", 14).attr("y", 22)
  .attr("width", 204).attr("height", 226)
  .attr("rx", 6)
  .attr("fill", "#ffffff")
  .attr("stroke", "#94a3b8")
  .attr("stroke-width", 1);

groupeCartonCadre.append("text")
  .attr("x", 24).attr("y", 40)
  .attr("font-size", 12)
  .attr("font-weight", 700)
  .attr("fill", "#1d2433")
  .text("Zoom : Nouakchott (3 wilayas)");

// Trait de rappel du carton vers Nouakchott sur la carte principale
const centreNkc = projection([-15.97, 18.09]);
svg.append("line")
  .attr("x1", 218).attr("y1", 190)
  .attr("x2", centreNkc[0]).attr("y2", centreNkc[1])
  .attr("stroke", "#64748b")
  .attr("stroke-width", 1)
  .attr("stroke-dasharray", "4 3");

const groupeCarte = svg.append("g").attr("class", "couche-wilayas");
const groupeCarton = svg.append("g").attr("class", "couche-carton");
const groupeEtiquettes = svg.append("g").attr("class", "couche-etiquettes");

// Indication discrète de la projection dans le coin inférieur gauche
svg.append("text")
  .attr("x", 16).attr("y", H - 14)
  .attr("font-size", 11)
  .attr("fill", "#525d70")
  .text("Projection : Equal Earth (aires égales) · Nord en haut");

const libellesCourts = {
  "Nouakchott Nord": "Nkc-Nord",
  "Nouakchott Ouest": "Nkc-Ouest",
  "Nouakchott Sud": "Nkc-Sud",
  "Dakhlet Nouadhibou": "D. Nouadhibou",
  "Hodh El Gharbi": "H. El Gharbi",
  "Hodh Chargui": "H. Chargui",
  "Tiris Zemmour": "T. Zemmour"
};

function dessinerCarte(cleMethode) {
  const m = methodes[cleMethode];
  const echelle = m.echelle;
  document.getElementById("info-methode").textContent = m.description;

  // Carte principale
  groupeCarte.selectAll("path.wilaya")
    .data(wilayas, d => d.pcode)
    .join("path")
    .attr("class", "wilaya")
    .attr("d", d => chemin(d.feature))
    .attr("fill", d => d.indicateur == null ? "#d1d5db" : echelle(d.indicateur));

  // Étiquettes sur les wilayas hors Nouakchott (évite la surcharge sur la capitale)
  const decalagesEtiquettes = {
    "Assaba": [-12, 8],
    "Hodh El Gharbi": [14, 0],
    "Gorgol": [-10, 2]
  };
  groupeEtiquettes.selectAll("text.etiquette-wilaya")
    .data(wilayas.filter(w => !nomsNouakchott.has(w.nom)), d => d.pcode)
    .join("text")
    .attr("class", "etiquette-wilaya")
    .attr("x", d => chemin.centroid(d.feature)[0] + (decalagesEtiquettes[d.nom]?.[0] ?? 0))
    .attr("y", d => chemin.centroid(d.feature)[1] + (decalagesEtiquettes[d.nom]?.[1] ?? 0))
    .text(d => `${libellesCourts[d.nom] ?? d.nom} (${fmt1(d.indicateur)} %)`);

  // Carton Nouakchott
  const wilayasNkc = wilayas.filter(w => nomsNouakchott.has(w.nom));
  groupeCarton.selectAll("path.wilaya-carton")
    .data(wilayasNkc, d => d.pcode)
    .join("path")
    .attr("class", "wilaya-carton")
    .attr("d", d => cheminCarton(d.feature))
    .attr("fill", d => d.indicateur == null ? "#d1d5db" : echelle(d.indicateur));

  groupeCarton.selectAll("text.etiquette-carton")
    .data(wilayasNkc, d => d.pcode)
    .join("text")
    .attr("class", "etiquette-carton")
    .attr("x", d => cheminCarton.centroid(d.feature)[0])
    .attr("y", d => cheminCarton.centroid(d.feature)[1])
    .text(d => `${libellesCourts[d.nom]} : ${fmt1(d.indicateur)} %`);

  // Légende HTML claire avec bornes exactes
  const bornes = [minVal, ...m.seuils, maxVal];
  const legendeDiv = d3.select("#legende");
  legendeDiv.html("");
  legendeDiv.append("div")
    .attr("class", "legende-titre")
    .text(`Légende — Taux de chômage 14–64 ans (%) · Méthode : ${m.nom}`);

  const items = legendeDiv.append("div").attr("class", "legende-items");
  for (let i = 0; i < k; i++) {
    const bas = bornes[i];
    const haut = bornes[i + 1];
    const opHaut = i === k - 1 ? "≤" : "<";
    const texte = i === k - 1
      ? `${fmt1(bas)} % à ${fmt1(haut)} %`
      : `${fmt1(bas)} % à ${opHaut} ${fmt1(haut)} %`;
    const item = items.append("span").attr("class", "legende-item");
    item.append("span").attr("class", "legende-carre").style("background", couleurs[i]);
    item.append("span").text(texte);
  }
  const absent = items.append("span").attr("class", "legende-item");
  absent.append("span").attr("class", "legende-carre").style("background", "#d1d5db");
  absent.append("span").text("Donnée absente");
}

const methodeInitiale = new URLSearchParams(location.search).get("methode");
const cleInitiale = methodes[methodeInitiale] ? methodeInitiale : "jenks";
d3.select("#select-methode").property("value", cleInitiale);
dessinerCarte(cleInitiale);
d3.select("#select-methode").on("change", function () {
  dessinerCarte(this.value);
});

document.getElementById("source").innerHTML =
  `<strong>Sources :</strong> ANSADE, 5e Recensement général de la population et de l'habitat (RGPH 2023, <code>dataset.csv</code>) ; ` +
  `limites administratives COD-AB v03 (ANSADE / OCHA, <code>geographic_data.geojson</code>). ` +
  `<strong>Projection :</strong> Equal Earth (aires égales). ` +
  `<strong>Note :</strong> L'échelle et la flèche du nord ne sont pas ajoutées car la carte couvre le pays entier, orienté nord en haut, avec une projection dont l'échelle linéaire varie selon la latitude. ` +
  `<strong>Auteur :</strong> Abdrahman Haimeda (22053) · Décembre 2026.`;
