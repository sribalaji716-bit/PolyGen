
import sqlite3
from pathlib import Path

DATABASE_PATH = Path(__file__).parent / "polygen.db"


def get_connection():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    connection = get_connection()

    try:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS generation_jobs (
                job_id TEXT PRIMARY KEY,
                prompt TEXT NOT NULL,
                status TEXT NOT NULL,
                asset_path TEXT,
                error_message TEXT,
                generation_type TEXT NOT NULL DEFAULT 'text',
                image_path TEXT
            )
            """
        )

        columns = connection.execute(
            "PRAGMA table_info(generation_jobs)"
        ).fetchall()

        column_names = [column["name"] for column in columns]

        migrations = {
            "asset_path": "TEXT",
            "error_message": "TEXT",
            "generation_type": "TEXT NOT NULL DEFAULT 'text'",
            "image_path": "TEXT",
        }

        for column_name, column_type in migrations.items():
            if column_name not in column_names:
                connection.execute(
                    f"ALTER TABLE generation_jobs "
                    f"ADD COLUMN {column_name} {column_type}"
                )

        connection.commit()

    finally:
        connection.close()
