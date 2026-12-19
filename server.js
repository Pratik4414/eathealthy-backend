import "dotenv/config";
import express from "express";
import cors from "cors";
import axios from "axios";
import fs from "fs";
import { pathToFileURL } from "url";

const indianFoodsPath = new URL("./data/indianFoods.json", import.meta.url);
const indianFoods = JSON.parse(fs.readFileSync(indianFoodsPath, "utf-8"));

const OPEN_FOOD_FACTS_URL = "https://world.openfoodfacts.org/cgi/search.pl";
const REQUEST_TIMEOUT_MS = 5000;
const MAX_FOOD_NAME_LENGTH = 100;
const MAX_QUANTITY = 100;

function parseAllowedOrigins(rawOrigins) {
  if (!rawOrigins || !rawOrigins.trim()) return null;
  return rawOrigins
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function createApp({
  httpClient = axios,
  foods = indianFoods,
  allowedOrigins = parseAllowedOrigins(process.env.CORS_ORIGIN),
} = {}) {
  const app = express();

  app.use(
    cors(
      allowedOrigins
        ? {
            origin(origin, callback) {
              if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
              }
              return callback(new Error("Origin not allowed by CORS"));
            },
          }
        : undefined
    )
  );
  app.use(express.json());

  app.get("/health", (_req, res) => {
    return res.json({ status: "ok" });
  });

  app.post("/get-nutrition", async (req, res) => {
    try {
      const { foodName, quantity = 1 } = req.body ?? {};

      if (typeof foodName !== "string" || !foodName.trim()) {
        return res.status(400).json({ error: "Food name must be a non-empty string" });
      }

      const normalizedFoodName = foodName.trim();
      if (normalizedFoodName.length > MAX_FOOD_NAME_LENGTH) {
        return res
          .status(400)
          .json({ error: `Food name must be ${MAX_FOOD_NAME_LENGTH} characters or fewer` });
      }

      const parsedQuantity = Number(quantity);
      if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0 || parsedQuantity > MAX_QUANTITY) {
        return res
          .status(400)
          .json({ error: `Quantity must be a number between 0 and ${MAX_QUANTITY}` });
      }

      // Layer 1: OpenFoodFacts lookup with timeout
      let product = null;
      try {
        const response = await httpClient.get(OPEN_FOOD_FACTS_URL, {
          params: {
            search_terms: normalizedFoodName,
            search_simple: 1,
            action: "process",
            json: 1,
          },
          timeout: REQUEST_TIMEOUT_MS,
        });

        if (response?.data?.products?.length > 0) {
          product = response.data.products[0];
        }
      } catch (_apiError) {
        // Fall through to local dataset when external lookup fails or times out
      }

      if (
        product?.nutriments &&
        Number.isFinite(Number(product.nutriments["energy-kcal_100g"]))
      ) {
        return res.json({
          source: "OpenFoodFacts",
          name: product.product_name || normalizedFoodName,
          calories: toFiniteNumber(product.nutriments["energy-kcal_100g"]) * parsedQuantity,
          protein: toFiniteNumber(product.nutriments.proteins_100g) * parsedQuantity,
          carbs: toFiniteNumber(product.nutriments.carbohydrates_100g) * parsedQuantity,
          fats: toFiniteNumber(product.nutriments.fat_100g) * parsedQuantity,
        });
      }

      // Layer 2: Local Indian food fallback dataset
      const lowerName = normalizedFoodName.toLowerCase();
      const match = Object.keys(foods).find((key) => lowerName.includes(key));

      if (match) {
        const entry = foods[match];
        return res.json({
          source: "Local Indian Database",
          name: match,
          calories: toFiniteNumber(entry.calories) * parsedQuantity,
          protein: toFiniteNumber(entry.protein) * parsedQuantity,
          carbs: toFiniteNumber(entry.carbs) * parsedQuantity,
          fats: toFiniteNumber(entry.fats) * parsedQuantity,
        });
      }

      return res.status(404).json({
        error: "Food not found in OpenFoodFacts or local database",
      });
    } catch (error) {
      console.error("SERVER ERROR:", error);
      return res.status(500).json({
        error: "Server error occurred",
      });
    }
  });

  return app;
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const port = Number(process.env.PORT) || 5000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}
