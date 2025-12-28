const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const GridFsStorage = require("multer-gridfs-storage");
const Grid = require("gridfs-stream");
const path = require("path");
require("dotenv").config();

const app = express();

// Middleware
app.use(express.json());
app.use(express.static("public"));

// MongoDB connection
const conn = mongoose.createConnection(process.env.MONGO_URI);

let gfs, gridfsBucket;

conn.once("open", () => {
  gridfsBucket = new mongoose.mongo.GridFSBucket(conn.db, {
    bucketName: "uploads"
  });
  gfs = Grid(conn.db, mongoose.mongo);
  gfs.collection("uploads");
  console.log("MongoDB connected");
});

// Storage engine
const storage = new GridFsStorage({
  url: process.env.MONGO_URI,
  file: (req, file) => {
    return {
      bucketName: "uploads",
      filename: `${Date.now()}-${file.originalname}`
    };
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (!file.originalname.match(/\.(jpg|jpeg|png|pdf|txt)$/)) {
      return cb(new Error("Only images, pdf & text files allowed"));
    }
    cb(null, true);
  }
});

// 📌 Upload file
app.post("/upload", upload.single("file"), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    res.json({
      message: "File uploaded successfully",
      file: req.file.filename
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 📌 Get all files
app.get("/files", async (req, res) => {
  try {
    const files = await gfs.files.find().toArray();
    if (!files.length) {
      return res.status(404).json({ error: "No files found" });
    }
    res.json(files);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 📌 View / Download file
app.get("/files/:filename", (req, res) => {
  try {
    gfs.files.findOne({ filename: req.params.filename }, (err, file) => {
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }
      gridfsBucket.openDownloadStream(file._id).pipe(res);
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 📌 Delete file
app.delete("/files/:id", async (req, res) => {
  try {
    await gridfsBucket.delete(new mongoose.Types.ObjectId(req.params.id));
    res.json({ message: "File deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Global error handler
app.use((err, req, res, next) => {
  res.status(400).json({ error: err.message });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
