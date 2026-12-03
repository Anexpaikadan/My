-- KAITHI migration 005: Ludo. Its state lives in game_states like Thaayam, so only the game list changes.
SET NAMES utf8mb4;
ALTER TABLE rooms MODIFY game ENUM('kallan_police','rummy','kazhutha','thaayam','ludo') NOT NULL;
