// Partie 2 : Mon récit interactif en D3 (tâches 2.1 à 2.5).

const fr = d3.formatLocale({
  decimal: ",",
  thousands: "\u202f",
  grouping: [3],
  currency: ["", " €"]
});
const fmtInt = fr.format(",.0f");
const fmt1 = fr.format(".1f");
const fmt2 = fr.format(".2f");

let lignes, geoBrut, correspondance;
try {
  [lignes, geoBrut, correspondance] = await Promise.all([
    d3.csv("../data/dataset.csv", d3.autoType),
    d3.json("../data/geographic_data.geojson"),
    d3.csv("table_correspondance.csv")
  ]);
} catch (err) {
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  boite.textContent = "Données introuvables : ouvrez la page avec un serveur local depuis la racine du TP. Détail : " + err.message;
  throw err;
}

// --- Jointure attributaire validée (reprise de la partie 1) ---
const mapCorresp = new Map(correspondance.map(d => [d.nom_source, d.nom_geo]));
const ligneNationale = lignes.find(d => d.wilaya === "Total");
const indexDonnees = new Map(
  lignes
    .filter(d => d.wilaya !== "Total")
    .map(d => [mapCorresp.get(d.wilaya) ?? d.wilaya, d])
);

const geo = rembobinerPourD3(geoBrut);
const wilayas = geo.features.map(f => {
  const nom = f.properties.adm1_name;
  const d = indexDonnees.get(nom) ?? null;
  return {
    feature: f,
    pcode: f.properties.adm1_pcode,
    nom,
    area_sqkm: f.properties.area_sqkm,
    donnees: d,
    nb_chomeurs: d ? d.actifs_14_64 - d.occupes_14_64 : null
  };
});

if (wilayas.some(w => w.donnees === null)) {
  const boite = document.getElementById("erreur");
  boite.style.display = "block";
  boite.textContent = "Erreur de jointure : au moins une wilaya est sans donnée.";
}

// --- État partagé unique (tâche 2.3) ---
const etat = {
  survol: null,       // pcode survolé ou focalisé au clavier
  selection: [],      // jusqu'à 2 pcodes sélectionnés pour comparaison
  mode: "taux",       // "taux" | "effectifs"
  milieu: "ensemble"  // "ensemble" | "urbain" | "rural"
};

const SEUIL_PETITE_POP = 15000; // seuil annoncé pour l'avertissement sur milieu urbain/rural
const nomsNouakchott = new Set(["Nouakchott Ouest", "Nouakchott Nord", "Nouakchott Sud"]);
const couleurs = d3.schemeBlues[5];

function valeurPour(w) {
  if (etat.mode === "effectifs") return w.nb_chomeurs;
  if (etat.milieu === "urbain") return w.donnees.taux_chomage_14_64_urbain;
  if (etat.milieu === "rural") return w.donnees.taux_chomage_14_64_rural;
  return w.donnees.taux_chomage_14_64;
}

function populationPour(w) {
  if (etat.mode === "effectifs") return w.donnees.actifs_14_64;
  if (etat.milieu === "urbain") return w.donnees.population_urbaine;
  if (etat.milieu === "rural") return w.donnees.population_rurale;
  return w.donnees.pop_14_64;
}

function libellePopPour() {
  if (etat.mode === "effectifs") return "Actifs 14–64 ans";
  if (etat.milieu === "urbain") return "Population urbaine";
  if (etat.milieu === "rural") return "Population rurale";
  return "Population 14–64 ans";
}

function valeurNationale() {
  if (etat.mode === "effectifs") return null;
  if (etat.milieu === "urbain") return ligneNationale.taux_chomage_14_64_urbain;
  if (etat.milieu === "rural") return ligneNationale.taux_chomage_14_64_rural;
  return ligneNationale.taux_chomage_14_64;
}

function echelleCouleurActuelle() {
  const vals = wilayas.map(valeurPour).filter(v => v != null);
  const seuils = seuilsJenks(vals, 5);
  return { echelle: d3.scaleThreshold().domain(seuils).range(couleurs), seuils, vals };
}

// --- SVG 1 : Carte Equal Earth + Carton Nouakchott ---
const Lc = 540, Hc = 440;
const svgCarte = d3.select("#carte-svg-wrap")
  .append("svg")
  .attr("viewBox", `0 0 ${Lc} ${Hc}`)
  .attr("role", "img")
  .attr("aria-label", "Carte des wilayas de Mauritanie");

// Motif hachuré pour les valeurs absentes (Nouakchott en milieu rural)
const defs = svgCarte.append("defs");
const pattern = defs.append("pattern")
  .attr("id", "hachures")
  .attr("width", 6)
  .attr("height", 6)
  .attr("patternUnits", "userSpaceOnUse")
  .attr("patternTransform", "rotate(45)");
pattern.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#f1f5f9");
pattern.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 6)
  .attr("stroke", "#64748b").attr("stroke-width", 2);

const geoCollection = { type: "FeatureCollection", features: wilayas.map(w => w.feature) };
const projection = d3.geoEqualEarth().fitExtent([[145, 10], [Lc - 10, Hc - 12]], geoCollection);
const chemin = d3.geoPath(projection);

const featuresNkc = wilayas.filter(w => nomsNouakchott.has(w.nom)).map(w => w.feature);
const projCarton = d3.geoEqualEarth().fitExtent([[14, 34], [132, 152]], { type: "FeatureCollection", features: featuresNkc });
const cheminCarton = d3.geoPath(projCarton);

svgCarte.append("rect")
  .attr("x", 8).attr("y", 10).attr("width", 130).attr("height", 150)
  .attr("rx", 5).attr("fill", "#fff").attr("stroke", "#94a3b8");
svgCarte.append("text")
  .attr("x", 14).attr("y", 26).attr("font-size", 10.5).attr("font-weight", 700).attr("fill", "#1d2433")
  .text("Zoom : Nouakchott");

const centreNkc = projection([-15.97, 18.09]);
svgCarte.append("line")
  .attr("x1", 138).attr("y1", 130).attr("x2", centreNkc[0]).attr("y2", centreNkc[1])
  .attr("stroke", "#64748b").attr("stroke-dasharray", "3 3");

const gCartePolygones = svgCarte.append("g");
const gCarteCercles = svgCarte.append("g");
const gCartonPolygones = svgCarte.append("g");
const gCartonCercles = svgCarte.append("g");

// --- SVG 2 : Barres horizontales triées ---
const Lb = 500, Hb = 440;
const mb = { top: 26, right: 64, bottom: 34, left: 128 };
const svgBarres = d3.select("#barres-svg-wrap")
  .append("svg")
  .attr("viewBox", `0 0 ${Lb} ${Hb}`)
  .attr("role", "img")
  .attr("aria-label", "Classement des 15 wilayas");

const gBarres = svgBarres.append("g").attr("transform", `translate(${mb.left},${mb.top})`);
const lInt = Lb - mb.left - mb.right;
const hInt = Hb - mb.top - mb.bottom;

const gAxeX = gBarres.append("g").attr("transform", `translate(0,${hInt})`);
const gAxeY = gBarres.append("g");
const gRefNat = gBarres.append("g");
const gRects = gBarres.append("g");
const gLabels = gBarres.append("g");

// --- SVG 3 : Contre-exemple (Nuage de points : niveau universitaire vs chômage) ---
const Ls = 860, Hs = 340;
const ms = { top: 20, right: 120, bottom: 44, left: 56 };
const svgScatter = d3.select("#scatter-svg-wrap")
  .append("svg")
  .attr("viewBox", `0 0 ${Ls} ${Hs}`)
  .attr("role", "img")
  .attr("aria-label", "Nuage de points entre part de niveau université et taux de chômage");

const gScatter = svgScatter.append("g").attr("transform", `translate(${ms.left},${ms.top})`);
const lsInt = Ls - ms.left - ms.right;
const hsInt = Hs - ms.top - ms.bottom;

const xSc = d3.scaleLinear()
  .domain([0, d3.max(wilayas, w => w.donnees.part_universite_10_plus * 100) * 1.1])
  .range([0, lsInt]);
const ySc = d3.scaleLinear()
  .domain([0, d3.max(wilayas, w => w.donnees.taux_chomage_14_64) * 1.12])
  .range([hsInt, 0]);
const rSc = d3.scaleSqrt()
  .domain([0, d3.max(wilayas, w => w.donnees.population)])
  .range([4, 22]);

gScatter.append("g")
  .attr("transform", `translate(0,${hsInt})`)
  .call(d3.axisBottom(xSc).ticks(6).tickFormat(d => `${fmt1(d)} %`));
gScatter.append("g")
  .call(d3.axisLeft(ySc).ticks(6).tickFormat(d => `${fmtInt(d)} %`));

gScatter.append("text")
  .attr("x", lsInt / 2).attr("y", hsInt + 36)
  .attr("text-anchor", "middle").attr("font-size", 12).attr("fill", "#1d2433")
  .text("Part de la population (10 ans et +) ayant un niveau Université (%)");
gScatter.append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -hsInt / 2).attr("y", -42)
  .attr("text-anchor", "middle").attr("font-size", 12).attr("fill", "#1d2433")
  .text("Taux de chômage 14–64 ans (%)");

const gPointsSc = gScatter.append("g");
const gLabelsSc = gScatter.append("g");

// --- Gestion des événements partagés ---
const infobulle = d3.select("#infobulle");

function placerInfobulle(event) {
  const x = event.clientX ?? 20;
  const y = event.clientY ?? 20;
  infobulle
    .style("left", Math.min(window.innerWidth - 270, x + 14) + "px")
    .style("top", Math.max(10, y - 16) + "px");
}

function afficherInfobulle(event, w) {
  const v = valeurPour(w);
  const pop = populationPour(w);
  const valTxt = v == null
    ? "Donnée absente (100 % urbain)"
    : (etat.mode === "effectifs" ? `${fmtInt(v)} chômeurs` : `${fmt1(v)} %`);
  const popTxt = pop == null ? "—" : `${fmtInt(pop)} hab.`;

  infobulle.html(
    `<strong>${w.nom}</strong><br>` +
    `Valeur : <strong>${valTxt}</strong><br>` +
    `${libellePopPour()} : ${popTxt}<br>` +
    `<span style="color:#525d70;font-size:11.5px;">Niveau université (10+) : ${fmt1(w.donnees.part_universite_10_plus * 100)} %</span>`
  ).style("opacity", 1);

  if (event && event.type && event.type.startsWith("pointer")) {
    placerInfobulle(event);
  } else if (event && event.target) {
    const rect = event.target.getBoundingClientRect();
    infobulle
      .style("left", Math.min(window.innerWidth - 270, rect.right + 8) + "px")
      .style("top", Math.max(10, rect.top) + "px");
  }
}

function masquerInfobulle() {
  infobulle.style("opacity", 0);
}

function basculerSelection(pcode) {
  const idx = etat.selection.indexOf(pcode);
  if (idx >= 0) {
    etat.selection.splice(idx, 1);
  } else {
    if (etat.selection.length >= 2) etat.selection.shift(); // garde au maximum 2 wilayas
    etat.selection.push(pcode);
  }
  mettreAJour();
}

function attacherInteractions(sel) {
  sel
    .attr("tabindex", "0")
    .on("pointerenter", (event, d) => {
      etat.survol = d.pcode;
      afficherInfobulle(event, d);
      mettreAJourStylesInteraction();
    })
    .on("pointermove", (event) => placerInfobulle(event))
    .on("pointerleave", () => {
      etat.survol = null;
      masquerInfobulle();
      mettreAJourStylesInteraction();
    })
    .on("focus", (event, d) => {
      etat.survol = d.pcode;
      afficherInfobulle(event, d);
      mettreAJourStylesInteraction();
    })
    .on("blur", () => {
      etat.survol = null;
      masquerInfobulle();
      mettreAJourStylesInteraction();
    })
    .on("click", (event, d) => {
      event.stopPropagation();
      basculerSelection(d.pcode);
    })
    .on("keydown", (event, d) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        basculerSelection(d.pcode);
      }
    });
}

function mettreAJourStylesInteraction() {
  const estSurvol = d => etat.survol === d.pcode;
  const estSel = d => etat.selection.includes(d.pcode);
  d3.selectAll(".wilaya, .wilaya-carton, .barre, .point-scatter")
    .classed("survol-actif", estSurvol)
    .classed("selection-active", estSel);
}

function mettreAJourTableauComparaison() {
  const cont = d3.select("#tableau-comparaison");
  if (etat.selection.length === 0) {
    cont.html(`<p style="margin:0;color:#525d70;font-size:0.9rem;">Aucune wilaya sélectionnée. Cliquez sur une première wilaya, puis une deuxième pour comparer leurs taux et effectifs.</p>`);
    return;
  }
  const choisies = etat.selection.map(pc => wilayas.find(w => w.pcode === pc)).filter(Boolean);
  let html = `<table class="comp"><thead><tr>
    <th>Wilaya</th>
    <th>Taux chômage (ensemble)</th>
    <th>Taux affiché</th>
    <th>Chômeurs (14–64)</th>
    <th>Occupés (14–64)</th>
    <th>${libellePopPour()}</th>
    <th>Écart au taux national (26,4 %)</th>
  </tr></thead><tbody>`;

  for (const w of choisies) {
    const v = valeurPour(w);
    const pop = populationPour(w);
    const ecart = w.donnees.taux_chomage_14_64 - ligneNationale.taux_chomage_14_64;
    const signe = ecart >= 0 ? "+" : "";
    html += `<tr>
      <td><strong>${w.nom}</strong></td>
      <td>${fmt1(w.donnees.taux_chomage_14_64)} %</td>
      <td>${v == null ? "Donnée absente" : (etat.mode === "effectifs" ? fmtInt(v) : fmt1(v) + " %")}</td>
      <td>${fmtInt(w.nb_chomeurs)}</td>
      <td>${fmtInt(w.donnees.occupes_14_64)}</td>
      <td>${pop == null ? "—" : fmtInt(pop)}</td>
      <td>${signe}${fmt1(ecart)} pts</td>
    </tr>`;
  }
  html += `</tbody></table>`;
  cont.html(html);
}

// --- Fonction centrale de mise à jour (toutes les vues lisent `etat`) ---
function mettreAJour() {
  const estEffectifs = etat.mode === "effectifs";
  const { echelle, seuils, vals } = echelleCouleurActuelle();
  const maxVal = d3.max(vals);
  const minVal = d3.min(vals);
  const rCercle = d3.scaleSqrt().domain([0, maxVal]).range([0, 26]);
  const rCarton = d3.scaleSqrt().domain([0, maxVal]).range([0, 20]);

  // Titre dynamique et boutons
  const libMilieu = etat.milieu === "ensemble" ? "ensemble" : `milieu ${etat.milieu}`;
  document.getElementById("titre-carte").textContent = estEffectifs
    ? "Carte en cercles proportionnels : nombre de chômeurs (14–64 ans)"
    : `Carte choroplèthe : taux de chômage 14–64 ans (${libMilieu}, %)`;
  document.getElementById("titre-barres").textContent = estEffectifs
    ? "Classement par nombre de chômeurs (effectifs)"
    : `Classement par taux de chômage (${libMilieu}, %)`;

  // Avertissement petites populations (tâche 2.4)
  const avert = document.getElementById("avertissement-population");
  if (!estEffectifs && etat.milieu !== "ensemble") {
    const petites = wilayas.filter(w => {
      const pop = populationPour(w);
      return pop != null && pop < SEUIL_PETITE_POP;
    });
    if (petites.length > 0) {
      avert.style.display = "block";
      avert.innerHTML = `<strong>Avertissement (petites populations &lt; ${fmtInt(SEUIL_PETITE_POP)} hab.) :</strong> ` +
        `En milieu ${etat.milieu}, ${petites.map(w => `${w.nom} (${fmtInt(populationPour(w))} hab.)`).join(", ")} ` +
        `reposent sur des effectifs réduits ; un taux bas ou élevé y est plus sensible aux variations.`;
    } else {
      avert.style.display = "none";
    }
  } else {
    avert.style.display = "none";
  }

  // 1. Carte principale : polygones
  gCartePolygones.selectAll("path.wilaya")
    .data(wilayas, d => d.pcode)
    .join("path")
    .attr("class", "wilaya")
    .attr("d", d => chemin(d.feature))
    .attr("stroke", "#ffffff")
    .attr("stroke-width", 0.9)
    .attr("fill", d => {
      if (estEffectifs) return "#eef2f7";
      const v = valeurPour(d);
      return v == null ? "url(#hachures)" : echelle(v);
    })
    .call(attacherInteractions);

  // 1b. Cercles proportionnels sur carte principale (mode effectifs)
  gCarteCercles.selectAll("circle.cercle-wilaya")
    .data(estEffectifs ? wilayas.filter(w => !nomsNouakchott.has(w.nom)) : [], d => d.pcode)
    .join("circle")
    .attr("class", "cercle-wilaya")
    .attr("cx", d => chemin.centroid(d.feature)[0])
    .attr("cy", d => chemin.centroid(d.feature)[1])
    .attr("r", d => rCercle(valeurPour(d)))
    .attr("fill", "#1d4ed8")
    .attr("fill-opacity", 0.55)
    .attr("stroke", "#1e3a8a")
    .attr("stroke-width", 1.1)
    .attr("pointer-events", "none");

  // 1c. Carton Nouakchott
  const wilayasNkc = wilayas.filter(w => nomsNouakchott.has(w.nom));
  gCartonPolygones.selectAll("path.wilaya-carton")
    .data(wilayasNkc, d => d.pcode)
    .join("path")
    .attr("class", "wilaya-carton")
    .attr("d", d => cheminCarton(d.feature))
    .attr("stroke", "#ffffff")
    .attr("stroke-width", 1)
    .attr("fill", d => {
      if (estEffectifs) return "#eef2f7";
      const v = valeurPour(d);
      return v == null ? "url(#hachures)" : echelle(v);
    })
    .call(attacherInteractions);

  gCartonCercles.selectAll("circle.cercle-carton")
    .data(estEffectifs ? wilayasNkc : [], d => d.pcode)
    .join("circle")
    .attr("class", "cercle-carton")
    .attr("cx", d => cheminCarton.centroid(d.feature)[0])
    .attr("cy", d => cheminCarton.centroid(d.feature)[1])
    .attr("r", d => rCarton(valeurPour(d)))
    .attr("fill", "#1d4ed8")
    .attr("fill-opacity", 0.55)
    .attr("stroke", "#1e3a8a")
    .attr("stroke-width", 1)
    .attr("pointer-events", "none");

  // Légende de la carte
  const leg = d3.select("#legende");
  leg.html("");
  if (estEffectifs) {
    leg.append("strong").text("Légende — Nombre de chômeurs (cercles proportionnels, échelle √) : ");
    const items = leg.append("div").attr("class", "legende-items");
    items.append("span").text(`Min : ${fmtInt(minVal)} · Max : ${fmtInt(maxVal)} chômeurs`);
  } else {
    leg.append("strong").text(`Légende — Taux de chômage (${libMilieu}, Jenks 5 classes) :`);
    const items = leg.append("div").attr("class", "legende-items");
    const bornes = [minVal, ...seuils, maxVal];
    for (let i = 0; i < 5; i++) {
      const it = items.append("span").attr("class", "legende-item");
      it.append("span").attr("class", "legende-carre").style("background", couleurs[i]);
      it.append("span").text(`${fmt1(bornes[i])}–${fmt1(bornes[i + 1])} %`);
    }
    if (etat.milieu === "rural") {
      const hach = items.append("span").attr("class", "legende-item");
      hach.append("span").attr("class", "legende-carre")
        .style("background", "repeating-linear-gradient(45deg, #f1f5f9, #f1f5f9 3px, #64748b 3px, #64748b 4px)");
      hach.append("span").text("Donnée absente (100 % urbain)");
    }
  }

  // 2. Barres horizontales triées (.data(..., d => d.pcode) + .join() + transition)
  const wilayasTriees = [...wilayas].sort((a, b) => {
    const va = valeurPour(a), vb = valeurPour(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return d3.descending(va, vb);
  });

  const xB = d3.scaleLinear().domain([0, maxVal * 1.12]).range([0, lInt]);
  const yB = d3.scaleBand().domain(wilayasTriees.map(w => w.pcode)).range([0, hInt]).padding(0.22);

  gAxeX.transition().duration(450)
    .call(d3.axisBottom(xB).ticks(5).tickFormat(d => estEffectifs ? fmtInt(d) : `${fmtInt(d)} %`));
  gAxeY.transition().duration(450)
    .call(d3.axisLeft(yB).tickFormat(pc => wilayas.find(w => w.pcode === pc)?.nom ?? pc));

  // Trait de référence national (uniquement en mode taux)
  const valNat = valeurNationale();
  gRefNat.selectAll("line.ref-nat")
    .data(valNat != null ? [valNat] : [])
    .join("line")
    .attr("class", "ref-nat")
    .attr("x1", d => xB(d)).attr("x2", d => xB(d))
    .attr("y1", -6).attr("y2", hInt)
    .attr("stroke", "#9a3412").attr("stroke-width", 1.6).attr("stroke-dasharray", "4 3");
  gRefNat.selectAll("text.ref-nat-txt")
    .data(valNat != null ? [valNat] : [])
    .join("text")
    .attr("class", "ref-nat-txt")
    .attr("x", d => xB(d)).attr("y", -10)
    .attr("text-anchor", "middle").attr("font-size", 11).attr("font-weight", 600).attr("fill", "#9a3412")
    .text(d => `National : ${fmt1(d)} %`);

  // Entrée : crée les <rect> manquants ; Mise à jour : anime position, largeur et couleur ; Sortie : supprime les absents
  gRects.selectAll("rect.barre")
    .data(wilayasTriees, d => d.pcode)
    .join("rect")
    .attr("class", "barre")
    .attr("x", 0)
    .attr("height", yB.bandwidth())
    .attr("rx", 2)
    .attr("stroke", "#334155")
    .attr("stroke-width", 0.4)
    .call(attacherInteractions)
    .transition().duration(450)
    .attr("y", d => yB(d.pcode))
    .attr("width", d => {
      const v = valeurPour(d);
      return v == null ? 0 : xB(v);
    })
    .attr("fill", d => {
      const v = valeurPour(d);
      if (v == null) return "#e2e8f0";
      return estEffectifs ? "#2563eb" : echelle(v);
    });

  gLabels.selectAll("text.lbl-barre")
    .data(wilayasTriees, d => d.pcode)
    .join("text")
    .attr("class", "lbl-barre")
    .attr("font-size", 10.5)
    .attr("fill", "#1d2433")
    .attr("dominant-baseline", "middle")
    .transition().duration(450)
    .attr("x", d => {
      const v = valeurPour(d);
      return v == null ? 4 : xB(v) + 5;
    })
    .attr("y", d => yB(d.pcode) + yB.bandwidth() / 2)
    .text(d => {
      const v = valeurPour(d);
      if (v == null) return "N/A (100 % urbain)";
      return estEffectifs ? fmtInt(v) : `${fmt1(v)} %`;
    });

  // 3. Nuage de points (contre-exemple : université vs chômage)
  gPointsSc.selectAll("circle.point-scatter")
    .data(wilayas, d => d.pcode)
    .join("circle")
    .attr("class", "point-scatter")
    .attr("cx", d => xSc(d.donnees.part_universite_10_plus * 100))
    .attr("cy", d => ySc(d.donnees.taux_chomage_14_64))
    .attr("r", d => rSc(d.donnees.population))
    .attr("fill", d => echelle(d.donnees.taux_chomage_14_64))
    .attr("fill-opacity", 0.85)
    .attr("stroke", "#1d2433")
    .attr("stroke-width", 1)
    .call(attacherInteractions);

  gLabelsSc.selectAll("text.lbl-scatter")
    .data(wilayas.filter(w =>
      w.nom === "Nouakchott Ouest" || w.nom === "Nouakchott Sud" ||
      w.nom === "Adrar" || w.nom === "Inchiri" || w.nom === "Hodh Chargui"
    ), d => d.pcode)
    .join("text")
    .attr("class", "lbl-scatter")
    .attr("x", d => xSc(d.donnees.part_universite_10_plus * 100) + rSc(d.donnees.population) + 4)
    .attr("y", d => ySc(d.donnees.taux_chomage_14_64) + 3)
    .attr("font-size", 11)
    .attr("fill", "#1d2433")
    .text(d => d.nom);

  mettreAJourTableauComparaison();
  mettreAJourStylesInteraction();
}

// --- Écouteurs des boutons de contrôle ---
d3.selectAll("button[data-mode]").on("click", function () {
  etat.mode = this.dataset.mode;
  d3.selectAll("button[data-mode]").classed("actif", false);
  d3.select(this).classed("actif", true);
  // Désactive le filtre milieu en mode effectifs (les effectifs affichés sont les chômeurs 14-64 ensemble)
  d3.selectAll("button[data-milieu]").property("disabled", etat.mode === "effectifs");
  mettreAJour();
});

d3.selectAll("button[data-milieu]").on("click", function () {
  if (etat.mode === "effectifs") return;
  etat.milieu = this.dataset.milieu;
  d3.selectAll("button[data-milieu]").classed("actif", false);
  d3.select(this).classed("actif", true);
  mettreAJour();
});

mettreAJour();
