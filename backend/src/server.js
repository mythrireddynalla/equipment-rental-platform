const express = require("express");
const cors = require("cors");
const initSqlJs = require("sql.js");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

const DB_FILE = path.join(__dirname, "..", "rental.db");
let db;

function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_FILE, Buffer.from(data));
}
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function one(sql, params = []) {
  return all(sql, params)[0] || null;
}
function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

async function start() {
  const SQL = await initSqlJs();
  db = fs.existsSync(DB_FILE)
    ? new SQL.Database(new Uint8Array(fs.readFileSync(DB_FILE)))
    : new SQL.Database();

  db.run(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer','owner'))
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS equipment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      location TEXT NOT NULL,
      daily_rate REAL NOT NULL CHECK(daily_rate >= 0),
      FOREIGN KEY(owner_id) REFERENCES users(id),
      FOREIGN KEY(category_id) REFERENCES categories(id)
    );
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      total_price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      pickup_status TEXT NOT NULL DEFAULT 'Not picked up',
      return_status TEXT NOT NULL DEFAULT 'Not returned',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(equipment_id) REFERENCES equipment(id),
      FOREIGN KEY(customer_id) REFERENCES users(id),
      CHECK(start_date <= end_date)
    );
    CREATE TABLE IF NOT EXISTS unavailable_periods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_id INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      reason TEXT DEFAULT 'Maintenance',
      FOREIGN KEY(equipment_id) REFERENCES equipment(id),
      CHECK(start_date <= end_date)
    );
  `);

  if (one("SELECT id FROM users LIMIT 1") === null) {
    db.run("INSERT INTO users(name,email,role) VALUES (?,?,?)", ["Demo Owner","owner@example.com","owner"]);
    db.run("INSERT INTO users(name,email,role) VALUES (?,?,?)", ["Demo Customer","customer@example.com","customer"]);
    db.run("INSERT INTO categories(name) VALUES (?),(?),(?),(?)", ["Tools","Electronics","Construction","Garden"]);
    db.run(`INSERT INTO equipment(owner_id,category_id,name,description,location,daily_rate)
      VALUES (1,1,'Cordless Drill','18V cordless drill with battery','Hyderabad',250),
             (1,2,'Projector','Full HD portable projector','Hyderabad',700),
             (1,3,'Ladder','Aluminium extension ladder','Secunderabad',180),
             (1,4,'Lawn Mower','Electric lawn mower','Hyderabad',500)`);
    saveDb();
  }

  app.get("/", (req,res) => res.json({message:"Equipment Rental API is running", endpoints:["GET /api/equipment","POST /api/bookings","GET /api/bookings","GET /api/categories"]}));
  app.get("/api/categories", (req,res) => res.json(all("SELECT * FROM categories ORDER BY name")));
  app.get("/api/equipment", (req,res) => {
    const { category, location } = req.query;
    let sql = `SELECT e.*, c.name AS category FROM equipment e JOIN categories c ON c.id=e.category_id WHERE 1=1`;
    const params = [];
    if (category) { sql += " AND c.name LIKE ?"; params.push(`%${category}%`); }
    if (location) { sql += " AND e.location LIKE ?"; params.push(`%${location}%`); }
    res.json(all(sql + " ORDER BY e.id DESC", params));
  });
  app.post("/api/equipment", (req,res) => {
    const { owner_id=1, category_id, name, description="", location, daily_rate } = req.body;
    if (!name || !location || !Number.isFinite(Number(daily_rate)) || Number(daily_rate) < 0 || !category_id) {
      return res.status(400).json({error:"name, location, category_id and a valid daily_rate are required"});
    }
    try {
      db.run("INSERT INTO equipment(owner_id,category_id,name,description,location,daily_rate) VALUES (?,?,?,?,?,?)",
        [owner_id,category_id,name,description,location,Number(daily_rate)]);
      const item = one("SELECT * FROM equipment WHERE id=last_insert_rowid()");
      saveDb();
      res.status(201).json(item);
    } catch(e) { res.status(400).json({error:e.message}); }
  });
  app.post("/api/equipment/:id/unavailable", (req,res) => {
    const { start_date, end_date, reason="Maintenance" } = req.body;
    if (!validDates(start_date,end_date)) return res.status(400).json({error:"Use valid YYYY-MM-DD dates; end date must not be before start date"});
    try {
      db.run("INSERT INTO unavailable_periods(equipment_id,start_date,end_date,reason) VALUES (?,?,?,?)",
        [Number(req.params.id),start_date,end_date,reason]);
      saveDb();
      res.status(201).json({message:"Unavailable period added"});
    } catch(e) { res.status(400).json({error:e.message}); }
  });
  app.post("/api/bookings", (req,res) => {
    const equipmentId = Number(req.body.equipment_id);
    const customerId = Number(req.body.customer_id || 2);
    const { start_date, end_date } = req.body;
    if (!Number.isInteger(equipmentId) || !validDates(start_date,end_date)) {
      return res.status(400).json({error:"Provide equipment_id and valid YYYY-MM-DD start_date/end_date"});
    }
    const equipment = one("SELECT * FROM equipment WHERE id=?", [equipmentId]);
    if (!equipment) return res.status(404).json({error:"Equipment not found"});
    const conflict = one(`SELECT id FROM bookings WHERE equipment_id=? AND status IN ('confirmed','pending')
      AND NOT (end_date < ? OR start_date > ?) LIMIT 1`, [equipmentId,start_date,end_date]);
    const maintenance = one(`SELECT id FROM unavailable_periods WHERE equipment_id=?
      AND NOT (end_date < ? OR start_date > ?) LIMIT 1`, [equipmentId,start_date,end_date]);
    if (conflict || maintenance) return res.status(409).json({error:"Equipment is not available for those dates"});
    // The availability check and insert are synchronous in this single-process SQLite API.
    // For multi-instance production deployments, use a DB transaction/locking strategy.
    const days = Math.round((Date.parse(end_date+"T00:00:00Z")-Date.parse(start_date+"T00:00:00Z"))/86400000)+1;
    const total = days * Number(equipment.daily_rate);
    try {
      db.run("BEGIN IMMEDIATE");
      const again = one(`SELECT id FROM bookings WHERE equipment_id=? AND status IN ('confirmed','pending')
        AND NOT (end_date < ? OR start_date > ?) LIMIT 1`, [equipmentId,start_date,end_date]);
      if (again) { db.run("ROLLBACK"); return res.status(409).json({error:"Just booked by another customer. Choose different dates."}); }
      db.run(`INSERT INTO bookings(equipment_id,customer_id,start_date,end_date,total_price,status)
        VALUES (?,?,?,?,?,'confirmed')`, [equipmentId,customerId,start_date,end_date,total]);
      const booking = one("SELECT * FROM bookings WHERE id=last_insert_rowid()");
      db.run("COMMIT");
      saveDb();
      res.status(201).json({message:"Booking confirmed",booking});
    } catch(e) {
      try { db.run("ROLLBACK"); } catch(_) {}
      res.status(400).json({error:e.message});
    }
  });
  app.get("/api/bookings", (req,res) => {
    const { customer_id } = req.query;
    const sql = `SELECT b.*, e.name AS equipment_name, e.location FROM bookings b JOIN equipment e ON e.id=b.equipment_id`;
    res.json(all(sql + (customer_id ? " WHERE b.customer_id=?" : "") + " ORDER BY b.id DESC", customer_id ? [Number(customer_id)] : []));
  });
  app.patch("/api/bookings/:id/status", (req,res) => {
    const allowed = ["pending","confirmed","rejected","cancelled"];
    const { status } = req.body;
    if (!allowed.includes(status)) return res.status(400).json({error:"Invalid status"});
    const exists = one("SELECT id FROM bookings WHERE id=?", [Number(req.params.id)]);
    if (!exists) return res.status(404).json({error:"Booking not found"});
    db.run("UPDATE bookings SET status=? WHERE id=?", [status,Number(req.params.id)]);
    saveDb();
    res.json({message:"Booking status updated"});
  });
  app.patch("/api/bookings/:id/tracking", (req,res) => {
    const { pickup_status, return_status } = req.body;
    const exists = one("SELECT id FROM bookings WHERE id=?", [Number(req.params.id)]);
    if (!exists) return res.status(404).json({error:"Booking not found"});
    db.run("UPDATE bookings SET pickup_status=COALESCE(?,pickup_status), return_status=COALESCE(?,return_status) WHERE id=?",
      [pickup_status || null, return_status || null, Number(req.params.id)]);
    saveDb();
    res.json({message:"Pickup/return tracking updated"});
  });

  const port = process.env.PORT || 4000;
  app.listen(port, "0.0.0.0", () => console.log(`Equipment Rental API running at http://localhost:${port}`));
}
function validDates(start,end) {
  if (typeof start !== "string" || typeof end !== "string") return false;
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(start) || !pattern.test(end) || end < start) return false;
  return !Number.isNaN(Date.parse(start)) && !Number.isNaN(Date.parse(end));
}
start().catch(err => { console.error(err); process.exit(1); });
