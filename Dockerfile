FROM node:22-bookworm-slim AS frontend-build

WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

WORKDIR /app
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend/app /app/backend/app
COPY --from=frontend-build /build/dist /app/frontend/dist
COPY datasets/exercises/free-exercise-db-main/exercises/*.json /app/datasets/exercises/free-exercise-db-main/exercises/
COPY datasets/indian_foods/Indian_Food_Nutrition_Processed.csv /app/datasets/indian_foods/Indian_Food_Nutrition_Processed.csv

CMD ["sh", "-c", "uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-10000}"]
