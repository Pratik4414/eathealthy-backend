# EatHealthy Backend

Nutrition lookup REST API for the [EatHealthy](https://github.com/Pratik4414/Eathealthy) frontend application.

## Overview

This Node.js/Express service accepts a food name and quantity, queries the OpenFoodFacts API first, and falls back to a small local Indian food JSON dataset when the external lookup fails or returns no match.

## Tech Stack

- Node.js (ESM)
- Express 5
- Axios
- CORS
- Dotenv
- Node.js built-in test runner (`node --test`)

## Project Structure

```text
eathealthy-backend/
├── data/
│   └── indianFoods.json   # Local fallback nutrition entries (5 dishes)
├── tests/
│   └── server.test.js     # Unit/API tests (mocked HTTP client)
├── .env.example
├── .gitignore
├── package.json
└── server.js
```

## Prerequisites

- Node.js 20+ recommended (uses built-in `node --test`)
- npm

## Installation

```bash
git clone https://github.com/Pratik4414/eathealthy-backend.git
cd eathealthy-backend
npm install
```

## Environment Variables

Copy `.env.example` to `.env`:

```ini
PORT=5000
CORS_ORIGIN=http://localhost:5173
```

- `PORT`: Server port (defaults to `5000`).
- `CORS_ORIGIN`: Optional comma-separated list of allowed origins. If omitted or empty, CORS allows all origins for local development.

## Running Locally

```bash
npm start
```

## Testing

```bash
npm run check
npm test
```

## API Reference

### `GET /health`

Health-check endpoint.

Response (`200 OK`):

```json
{ "status": "ok" }
```

### `POST /get-nutrition`

Looks up nutrition macros for a food item.

Request body:

```json
{
  "foodName": "vada pav",
  "quantity": 1
}
```

- `foodName` (required): non-empty string (max 100 characters).
- `quantity` (optional): finite number `> 0` and `<= 100` (defaults to `1`).

Success response (`200 OK`):

```json
{
  "source": "Local Indian Database",
  "name": "vada pav",
  "calories": 290,
  "protein": 6,
  "carbs": 35,
  "fats": 14
}
```

Error responses:
- `400 Bad Request`: invalid `foodName` or `quantity`.
- `404 Not Found`: food not found in OpenFoodFacts or the local dataset.
- `500 Internal Server Error`: unexpected server error.

## Related Repository

- Frontend & mobile app: [Pratik4414/Eathealthy](https://github.com/Pratik4414/Eathealthy)

## Limitations

- The local fallback dataset (`data/indianFoods.json`) currently contains 5 dishes (`vada pav`, `paneer butter masala`, `chicken biryani`, `masala dosa`, `samosa`), which do not cover all food labels in the frontend image-classification model.
- OpenFoodFacts nutrition values are per `100g` and are multiplied directly by `quantity`; portion-weight conversion is not implemented yet.
- `multer` is currently listed in `package.json` but unused by `server.js` (kept as-is until lockfile regeneration).
- No rate limiting or response caching is implemented.

## Future Improvements

- Expand `indianFoods.json` to match all food labels supported by the EatHealthy frontend scanner.
- Normalize portion units between OpenFoodFacts (`100g`) and per-serving local entries.
- Add response caching and rate limiting for external API protection.
- Remove the unused `multer` dependency during the next lockfile update.
