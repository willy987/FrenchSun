require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Constantes
const PORT = process.env.PORT || 3000;

/**
 * Récupère les chiffres clés pour la France
 */
app.get("/api/france", async (req, res) => {
    try {
        const sql = `
            WITH max_rss_dep AS (
                SELECT nom_dep
                FROM departement
                ORDER BY rss_00 DESC
                LIMIT 1
            )
            SELECT
                ROUND(AVG(d.rss_00) / 1000, 0) AS "Irradiation globale (kWh/m²/an)",
                ROUND(AVG(d.cs_00) / 1000, 1) AS "Irradiance par temps clair (kWh/m²/jour)",
                0 AS "Evolution depuis 2017 (%)"
            FROM departement d;
        `;

        const result = await db.query(sql);

        if (!result.rows || result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: "Aucune donnée disponible pour la France.",
            });
        }

        res.json({
            success: true,
            data: result.rows[0],
        });

    } catch (error) {
        console.error("Erreur SQL dans /api/france :", error);
        res.status(500).json({
            success: false,
            error: "Erreur interne lors de la récupération des données.",
        });
    }
});

/**
 * Recherche des communes par nom
 */
app.get("/api/communes", async (req, res) => {
    const { q } = req.query;

    if (!q || typeof q !== "string" || q.trim().length < 2) {
        return res.status(400).json({
            success: false,
            error: "Le paramètre 'q' doit être une chaîne de caractères d'au moins 2 caractères.",
        });
    }

    try {
        const searchTerm = `${q.trim()}%`;

        const sql = `
			WITH recherche AS (
				SELECT normalize_commune($1) AS terme
			),

			scores AS (
				SELECT
					c.code_dep,
					c.code_com,
					d.nom_dep,
					c.nom_com,
					ROUND(c.rss_00 / 1000, 0) AS rss_00,
					ROUND(c.rss_01 / 1000, 0) AS rss_01,
					ROUND(c.rss_02 / 1000, 0) AS rss_02,
					ROUND(c.rss_03 / 1000, 0) AS rss_03,
					ROUND(c.rss_04 / 1000, 0) AS rss_04,
					ROUND(c.rss_05 / 1000, 0) AS rss_05,
					ROUND(c.rss_06 / 1000, 0) AS rss_06,
					ROUND(c.rss_07 / 1000, 0) AS rss_07,
					ROUND(c.rss_08 / 1000, 0) AS rss_08,
					ROUND(c.rss_09 / 1000, 0) AS rss_09,
					ROUND(c.rss_10 / 1000, 0) AS rss_10,
					ROUND(c.rss_11 / 1000, 0) AS rss_11,
					ROUND(c.rss_12 / 1000, 0) AS rss_12,

					normalize_commune(c.nom_com) AS nom_norm,

					levenshtein(
						r.terme,
						left(normalize_commune(c.nom_com), length(r.terme))
					) AS distance,

					similarity(
						normalize_commune(c.nom_com),
						r.terme
					) AS similitude

				FROM commune c
				JOIN departement d
				  ON d.code_dep = c.code_dep
				CROSS JOIN recherche r
			)

			SELECT *

			FROM scores
			WHERE
				   nom_norm LIKE (SELECT terme FROM recherche) || '%'
				OR distance <= 5
				OR similitude > 0.35

			ORDER BY
				CASE
					WHEN nom_norm = (SELECT terme FROM recherche) THEN 0
					WHEN nom_norm LIKE (SELECT terme FROM recherche) || '%' THEN 1
					ELSE 2
				END,
				distance,
				similitude DESC,
				nom_com

			LIMIT 10;
        `;

        const result = await db.query(sql, [searchTerm]);

        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length,
        });

    } catch (err) {
        console.error("Erreur SQL dans /api/communes :", err);
        res.status(500).json({
            success: false,
            error: "Erreur interne lors de la recherche des communes.",
        });
    }
});

/**
 * Recherche des adresses par code département, code commune et nom d'adresse
 */
app.get("/api/adresse", async (req, res) => {
    const { code_dep, code_com, q } = req.query;

    // Validation des paramètres obligatoires
    if (!code_dep || !code_com || !q || typeof q !== "string" || q.trim().length < 2) {
        return res.status(400).json({
            success: false,
            error: "Les paramètres 'code_dep', 'code_com' et 'q' sont requis. 'q' doit être une chaîne de caractères d'au moins 2 caractères.",
        });
    }

    try {
        const searchTerm = `%${q.trim()}%`;

        const sql = `
			WITH recherche AS (
				SELECT normalize_adresse($3) AS texte
			),

			scores AS (
				SELECT
					a.adresse,
					a.lon,
					a.lat,
					a.zone,
					a.sid,
					a.adresse_norm,

					levenshtein(
						r.texte,
						left(a.adresse_norm, length(r.texte) + 2)
					) AS distance,

					similarity(
						a.adresse_norm,
						r.texte
					) AS score

				FROM adresse a
				CROSS JOIN recherche r
				WHERE
					a.code_dep = $1
					AND a.code_com = $2
			)
			
			SELECT
				adresse,
				lon,
				lat,
				zone,
				sid,
				distance,
				score
				
			FROM scores
			
			ORDER BY
				CASE
					WHEN adresse_norm LIKE (SELECT texte FROM recherche) || '%' THEN 0
					WHEN adresse_norm LIKE '%' || (SELECT texte FROM recherche) || '%' THEN 1
					ELSE 2
				END,
				distance,
				score DESC,
				adresse
				
			LIMIT 20;
			`;

        const result = await db.query(sql, [code_dep, code_com, searchTerm]);

        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length,
        });

    } catch (err) {
        console.error("Erreur SQL dans /api/adresse :", err);
        res.status(500).json({
            success: false,
            error: "Erreur interne lors de la recherche des adresses.",
        });
    }
});

/**
 * Récupère les données GHI (Global Horizontal Irradiation) pour une zone et un sid donnés
 * Paramètres requis : zone, sid
 */
app.get("/api/adresse_ghi", async (req, res) => {
    const { zone, sid } = req.query;

    // Validation des paramètres
    if (!zone || !sid) {
        return res.status(400).json({
            success: false,
            error: "Les paramètres 'zone' et 'sid' sont obligatoires.",
        });
    }

    try {
        const sql = `
            SELECT
                ROUND(g.rss_00 / 1000, 0) AS "rss_00",
                ROUND(g.rss_01 / 1000, 0) AS "rss_01",
                ROUND(g.rss_02 / 1000, 0) AS "rss_02",
                ROUND(g.rss_03 / 1000, 0) AS "rss_03",
                ROUND(g.rss_04 / 1000, 0) AS "rss_04",
                ROUND(g.rss_05 / 1000, 0) AS "rss_05",
                ROUND(g.rss_06 / 1000, 0) AS "rss_06",
                ROUND(g.rss_07 / 1000, 0) AS "rss_07",
                ROUND(g.rss_08 / 1000, 0) AS "rss_08",
                ROUND(g.rss_09 / 1000, 0) AS "rss_09",
                ROUND(g.rss_10 / 1000, 0) AS "rss_10",
                ROUND(g.rss_11 / 1000, 0) AS "rss_11",
                ROUND(g.rss_12 / 1000, 0) AS "rss_12"
            FROM ghi_zone g
            WHERE g.zone = $1 AND g.sid = $2
            LIMIT 1;
        `;

        const result = await db.query(sql, [zone, sid]);

        if (!result.rows || result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: "Aucune donnée GHI trouvée pour cette zone et ce sid.",
            });
        }

        res.json({
            success: true,
            data: result.rows[0],
        });

    } catch (err) {
        console.error("Erreur SQL dans /api/adresse_ghi :", err);
        res.status(500).json({
            success: false,
            error: "Erreur interne lors de la récupération des données GHI.",
        });
    }
});

// Démarrage du serveur
app.listen(PORT, () => {
    console.log("");
    console.log("========================================");
    console.log(" FrenchSun API");
    console.log("========================================");
    console.log(` Serveur : http://localhost:${PORT}`);
    console.log(` Environnement : ${process.env.NODE_ENV || "development"}`);
    console.log("========================================");
    console.log("");
});