'use strict';

const { pool } = require('../config/db');

async function add(propertyId, filePath, isPrimary, sortOrder) {
  const [result] = await pool.execute(
    'INSERT INTO property_images (property_id, file_path, is_primary, sort_order) VALUES (?, ?, ?, ?)',
    [propertyId, filePath, isPrimary ? 1 : 0, sortOrder]
  );
  return result.insertId;
}

async function setPrimary(propertyId, imageId) {
  await pool.execute(
    'UPDATE property_images SET is_primary = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE property_id = ?',
    [imageId, propertyId]
  );
}

async function remove(propertyId, imageId) {
  const [result] = await pool.execute(
    'DELETE FROM property_images WHERE property_id = ? AND id = ?',
    [propertyId, imageId]
  );
  return result.affectedRows > 0;
}

async function forProperty(propertyId) {
  const [rows] = await pool.execute(
    'SELECT * FROM property_images WHERE property_id = ? ORDER BY is_primary DESC, sort_order ASC',
    [propertyId]
  );
  return rows;
}

async function countForProperty(propertyId) {
  const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM property_images WHERE property_id = ?', [
    propertyId,
  ]);
  return rows[0].total;
}

module.exports = { add, setPrimary, remove, forProperty, countForProperty };
