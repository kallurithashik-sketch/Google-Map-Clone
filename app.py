
from flask import Flask, render_template, request, jsonify
import sqlite3
from datetime import datetime

app = Flask(__name__)

DATABASE = "database.db"


# ---------------- DATABASE CONNECTION ----------------

def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


# ---------------- CREATE TABLES ----------------

def init_db():
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            query TEXT NOT NULL,
            category TEXT,
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            address TEXT,
            latitude REAL,
            longitude REAL,
            category TEXT,
            created_at TEXT NOT NULL,
            UNIQUE(name, latitude, longitude)
        )
    """)

    conn.commit()
    conn.close()


# ---------------- HOME PAGE ----------------

@app.route("/")
def home():
    return render_template("index.html")


# ---------------- SEARCH HISTORY API ----------------

@app.route("/api/history", methods=["GET"])
def get_history():
    conn = get_db()

    rows = conn.execute("""
        SELECT * FROM history
        ORDER BY id DESC
    """).fetchall()

    conn.close()

    return jsonify([dict(row) for row in rows])


@app.route("/api/history", methods=["POST"])
def add_history():
    data = request.get_json(silent=True) or {}

    query = data.get("query", "").strip()
    category = data.get("category", "")

    if not query:
        return jsonify({"error": "Search query is required"}), 400

    conn = get_db()

    conn.execute("""
        INSERT INTO history (query, category, created_at)
        VALUES (?, ?, ?)
    """, (
        query,
        category,
        datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    ))

    conn.commit()
    conn.close()

    return jsonify({"message": "Search saved"}), 201


@app.route("/api/history", methods=["DELETE"])
def clear_history():
    conn = get_db()

    conn.execute("DELETE FROM history")
    conn.commit()
    conn.close()

    return jsonify({"message": "History cleared"})


# ---------------- FAVORITES API ----------------

@app.route("/api/favorites", methods=["GET"])
def get_favorites():
    conn = get_db()

    rows = conn.execute("""
        SELECT * FROM favorites
        ORDER BY id DESC
    """).fetchall()

    conn.close()

    return jsonify([dict(row) for row in rows])


@app.route("/api/favorites", methods=["POST"])
def add_favorite():
    data = request.get_json(silent=True) or {}

    name = data.get("name", "").strip()

    if not name:
        return jsonify({"error": "Place name is required"}), 400

    conn = get_db()

    try:
        conn.execute("""
            INSERT OR IGNORE INTO favorites
            (name, address, latitude, longitude, category, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            name,
            data.get("address", ""),
            data.get("latitude"),
            data.get("longitude"),
            data.get("category", ""),
            datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        ))

        conn.commit()

    finally:
        conn.close()

    return jsonify({"message": "Favorite saved"}), 201


@app.route("/api/favorites/<int:favorite_id>", methods=["DELETE"])
def delete_favorite(favorite_id):
    conn = get_db()

    conn.execute("""
        DELETE FROM favorites WHERE id = ?
    """, (favorite_id,))

    conn.commit()
    conn.close()

    return jsonify({"message": "Favorite removed"})


# ---------------- RUN SERVER ----------------

if __name__ == "__main__":
    init_db()
    print("Smart Location Finder backend started!")
    print("Open: http://127.0.0.1:5000")

    app.run(debug=True)
