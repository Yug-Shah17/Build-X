const express = require("express");
const { analyze } = require("../controllers/analyzeController");
const { diffScope } = require("../controllers/diffScopeController");

const router = express.Router();

router.post("/analyze", analyze);
router.post("/diff-scope", diffScope);

module.exports = router;
