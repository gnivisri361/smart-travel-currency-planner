const fs = require('fs');
const path = require('path');
require('dotenv').config();

const dbFile = process.env.DATABASE_FILE || 'travel_planner.db';
const dbPath = path.resolve(__dirname, '..', dbFile);
const backupDir = path.resolve(__dirname, '..', 'backups');

function runBackup() {
  console.log('🔄 Initiating SQLite Database Backup...');
  
  if (!fs.existsSync(dbPath)) {
    console.error(`❌ Error: Database file not found at ${dbPath}`);
    process.exit(1);
  }

  // Create backups folder if missing
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
    console.log(`📁 Created backup directory: ${backupDir}`);
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = `backup_${timestamp}.db`;
  const destPath = path.join(backupDir, backupFile);

  // Copy database file
  fs.copyFileSync(dbPath, destPath);
  console.log(`✅ SQLite backup created successfully at: ${destPath}`);

  // Rotate Backups (Keep only the 7 most recent backups)
  rotateBackups();
}

function rotateBackups() {
  const files = fs.readdirSync(backupDir)
    .filter(file => file.startsWith('backup_') && file.endsWith('.db'))
    .map(file => ({
      name: file,
      path: path.join(backupDir, file),
      time: fs.statSync(path.join(backupDir, file)).mtime.getTime()
    }))
    .sort((a, b) => b.time - a.time); // Descending order (newest first)

  if (files.length > 7) {
    console.log(`🧹 Rotating backups (keeping newest 7 backups)...`);
    const toDelete = files.slice(7);
    toDelete.forEach(f => {
      fs.unlinkSync(f.path);
      console.log(`  🗑️ Deleted obsolete backup: ${f.name}`);
    });
  }
}

runBackup();
