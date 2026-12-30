require("dotenv").config();
const crypto = require("crypto");
const { Resend } = require("resend");
const express = require("express");
const path = require("path");
const fs = require("fs");
const http = require("http");
const bcrypt = require("bcrypt");
const multer = require("multer");
const hbs = require("hbs");
const session = require("express-session");
const tenantMiddleware = require("./middleware/tenantMiddleware");
// ✅ ADD THIS LINE
const schemas = require("./schemas");
const { Server } = require("socket.io");
// ==========================================================
// KSHEERA MASTER MODELS
// ==========================================================

const {
    mongoose,
    connectDB,
    CollectionAgent,
    Counter,
    getTenantConnection
} = require("./mongodb");
const app = express();
const server = http.createServer(app);
const io = new Server(server);


const { setIo } = require("./socketService");
setIo(io);

const { recalculateFarmer } = require("./recalculateService");

/* Multer Configuration */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, "../public/uploads"));
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  }
});

const upload = multer({ storage });
/* Middlewares */
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

/* Session Middleware */
app.use(
  session({
    secret: "milk-accounting-secret",
    resave: false,
    saveUninitialized: false
  })
);
app.use(tenantMiddleware);


/* Authentication Middlewares */
function isAgentLoggedIn(req, res, next) {
  if (!req.session.agent) {
    return res.redirect("/collectionagentlogin");
  }
  next();
}

function isFarmerLoggedIn(req, res, next) {
    if (
        !req.session.farmer ||
        !req.session.tenantId ||
        !req.session.databaseName ||
        req.session.role !== "FARMER"
    ) {
        return res.redirect("/farmerlogin");
    }

    next();
}
// ==========================================
// 🌟 HANDLEBARS HELPERS
// ==========================================
hbs.registerHelper("ifEquals", function (arg1, arg2, options) {
  return arg1 === arg2 ? options.fn(this) : options.inverse(this);
});

hbs.registerHelper("eq", function (a, b) {
  return a === b;
});

hbs.registerHelper("inc", function (value) {
  return value + 1;
});

hbs.registerHelper("formatDate", function (date) {
  if (!date) return "-";
  return new Date(date).toLocaleDateString("en-IN");
});

// ==========================================
// 🌟 VIEW ENGINE CONFIGURATION
// ==========================================
app.set("view engine", "hbs");

const templatesPath = path.resolve(__dirname, "../templates");
app.set("views", templatesPath);

app.engine("hbs", hbs.__express);
hbs.registerPartials(templatesPath);
// Explicit SweetAlert partial registration
const sweetAlertPartialPath = path.join(
    templatesPath,
    "sweetalert-scripts.hbs"
);

hbs.registerPartial(
    "sweetalert-scripts",
    fs.readFileSync(sweetAlertPartialPath, "utf8")
);

app.use(express.static(path.join(__dirname, "../public")));
hbs.registerHelper("formatDate", function(date) {
    if (!date) return "";

    return new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
});

// ==========================================
// 🚀 ROUTES SECTION
// ==========================================

/* ========================================================
   PUBLIC ROUTES (No tenant required)
   ======================================================== */
app.get("/", (req, res) => {
  res.render("home");
});

app.get("/collectionagentlogin", (req, res) => {
    const alert = req.session.alert || null;
    delete req.session.alert;

    res.render("collectionagentlogin", { alert });
});
app.get("/farmerlogin", (req, res) => {
  res.render("farmerlogin");
});

app.get("/collectionagentsignup", (req, res) => {
  res.render("collectionagentsignup");
});

app.get("/farmersignup", (req, res) => {
  res.render("farmersignup");
});

app.get("/farmerforgotpassword", (req, res) => {
  res.render("farmerforgotpassword");
});

app.get("/collectionagentforgotpassword", (req, res) => {
  res.render("collectionagentforgotpassword");
});
app.get("/adminlogin", (req, res) => {
    res.render("adminlogin");
});

app.get("/adminforgotpassword", (req, res) => {
    res.render("adminforgotpassword");
});
app.get("/super-admin/login", (req, res) => {
    res.render("adminlogin");
});
app.get("/superadminlogin", (req, res) => {
    res.redirect("/super-admin/login");
});

/* ========================================================
   AUTHENTICATION ROUTES (Tenant-aware)
   ======================================================== */

/* Collection Agent Login */
/* Collection Agent Login */
// ==========================================================
// COLLECTION AGENT LOGIN (Ksheera SaaS Production)
// ==========================================================

app.post("/collectionagentlogin", async (req, res) => {

    try {

        // Accept Username OR Email
        const { username, password } = req.body;
const loginId = String(username || "").trim().toLowerCase();

if (!loginId || !password) {
    req.session.alert = {
        type: "warning",
        title: "Required Fields",
        message: "Please enter username and password."
    };

    return res.redirect("/collectionagentlogin");
}
        /*
         * Login happens BEFORE tenant is known.
         * Use master CollectionAgent collection.
         */
        // ==========================================================
// KSHEERA MASTER MODELS
// ==========================================================

        const agent = await CollectionAgent.findOne({
            $or: [
                { username: loginId },
                { email: loginId }
            ]
        });

        // User not found
        if (!agent) {
            req.session.alert = {
    type: "error",
    title: "Login Failed",
    message: "Invalid username or email."
};
return res.redirect("/collectionagentlogin");
}

        // Account status check
        if (agent.status !== "Active") {
            req.session.alert = {
    type: "warning",
    title: "Account Inactive",
    message: "Your account is inactive or blocked. Contact Super Admin."
};
return res.redirect("/collectionagentlogin");
}

        // Password verification
        const isMatch = await bcrypt.compare(password, agent.password);

        if (!isMatch) {
           req.session.alert = {
    type: "error",
    title: "Login Failed",
    message: "Invalid password."
};
return res.redirect("/collectionagentlogin");
}

        // Update login time
        agent.lastLoginAt = new Date();
        await agent.save();

        // ================= SESSION =================

        req.session.agent = agent._id;

        req.session.agentId = agent.agentId;

        req.session.agentName = agent.name;

        req.session.tenantId = agent.tenantId;

        req.session.databaseName = agent.databaseName;

        req.session.centerName = agent.centerName;

        req.session.role = agent.role;

        console.log("======================================");
        console.log("Collection Agent Login Success");
        console.log("Agent ID :", agent.agentId);
        console.log("Agent :", agent.name);
        console.log("Tenant ID :", agent.tenantId);
        console.log("Database :", agent.databaseName);
        console.log("======================================");

        // Redirect to Collection Agent Dashboard
        req.session.alert = {
    type: "success",
    title: "Login Successful",
    message: `Welcome ${agent.name}!`
};

return res.redirect("/collectionagentdashboardmenu");
    } catch (error) {

        console.log("Collection Agent Login Error :", error);

        req.session.alert = {
    type: "error",
    title: "Server Error",
    message: "Unable to process login. Please try again."
};

return res.redirect("/collectionagentlogin");
    }

});

/* Collection Agent Signup */
app.post("/collectionagentsignup", async (req, res) => {
  try {

    const {
      agentId,
      name,
      username,
      password,
      mobile,
      email,
      centerName,
      village,
      databaseName
    } = req.body;

    /*
     * Signup happens BEFORE tenant session exists.
     * Therefore use the global CollectionAgent
     * as the tenant/agent registry.
     */
    const { CollectionAgent } = require("./mongodb");

    const existingAgent =
      await CollectionAgent.findOne({
        $or: [
          { agentId },
          { username }
        ]
      });

    if (existingAgent) {
      return res.send(
        "Agent ID or Username already exists"
      );
    }

    const hashedPassword =
      await bcrypt.hash(password, 10);

    /*
     * Tenant database name
     */
    const tenantDatabase =
      databaseName || "ksheera_default";

    /*
     * Create agent ONLY in MASTER DB.
     * This record is used during login to identify
     * the tenant database.
     */
    await CollectionAgent.create({

      agentId,
      name,
      username,
      password: hashedPassword,
      mobile,
      email,
      centerName,
      village,

      databaseName: tenantDatabase

    });

    console.log(
      "Agent Created Successfully"
    );

    console.log(
      "Tenant DB:",
      tenantDatabase
    );

    res.redirect(
      "/collectionagentlogin"
    );

  } catch (error) {

    console.log(error);

    res
      .status(500)
      .send(
        "Unable to Create Account"
      );
  }
});
/* Collection Agent Logout */
app.get("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.log(err);
      return res.redirect("/collectionagentdashboardmenu");
    }
    res.clearCookie("connect.sid");
    res.redirect("/");
  });
});




/* ==========================================================
   COLLECTION AGENT FORGOT PASSWORD - MASTER DATABASE
   ========================================================== */

app.post("/collectionagentforgotpassword", async (req, res) => {
    let agent;

    const genericMessage =
        "If this email is registered, a password reset link will be sent.";

    // Safely clear a generated reset token
    const clearResetToken = async () => {
        if (!agent) return;

        try {
            agent.resetPasswordToken = null;
            agent.resetPasswordExpires = null;
            await agent.save();
        } catch (cleanupError) {
            console.error("Reset token cleanup failed:", cleanupError);
        }
    };

    try {
        const email = String(req.body.email || "")
            .trim()
            .toLowerCase();

        if (!email) {
            return res.status(400).send(
                "Please enter your registered email."
            );
        }

        // Resend configuration
        const apiKey = process.env.RESEND_API_KEY;
        const fromEmail = process.env.RESEND_FROM_EMAIL;
        const appUrl = process.env.APP_BASE_URL;

        if (!apiKey || !fromEmail || !appUrl) {
            console.error("Password reset email configuration is missing.");
            return res.status(500).send(
                "Email service is not configured."
            );
        }

        // Validate application URL
        let baseUrl;

        try {
            baseUrl = new URL(appUrl);

            if (baseUrl.protocol !== "https:") {
                throw new Error("APP_BASE_URL must use HTTPS.");
            }
        } catch (urlError) {
            console.error("Invalid APP_BASE_URL:", urlError.message);
            return res.status(500).send(
                "Password reset service is not configured correctly."
            );
        }

        // Find Collection Agent in MASTER DATABASE
        agent = await CollectionAgent.findOne({ email });

        if (!agent) {
            return res.status(200).send(genericMessage);
        }

        // Generate secure random token
        const rawToken = crypto.randomBytes(32).toString("hex");

        // Store only SHA-256 hash
        const hashedToken = crypto
            .createHash("sha256")
            .update(rawToken)
            .digest("hex");

        const expiry = new Date(Date.now() + 15 * 60 * 1000);

        agent.resetPasswordToken = hashedToken;
        agent.resetPasswordExpires = expiry;

        await agent.save();

        // Build reset URL
        const resetUrl = new URL(
            "/collectionagentresetpassword",
            baseUrl.origin
        );

        resetUrl.searchParams.set("token", rawToken);

        // Escape agent name before inserting into HTML
        const safeName = String(
            agent.name || "Collection Agent"
        ).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

        // Send email using Resend
        const resend = new Resend(apiKey);

        try {
            const result = await resend.emails.send({
                from: fromEmail,
                to: agent.email,
                subject: "Ksheera - Collection Agent Password Reset",
                html: `
                    <div style="font-family:Arial,sans-serif;
                                max-width:600px;margin:auto;">

                        <h2>Ksheera Password Reset</h2>

                        <p>Hello ${safeName},</p>

                        <p>
                            We received a request to reset your Ksheera
                            Collection Agent account password.
                        </p>

                        <p>
                            <a href="${resetUrl.toString()}"
                               style="display:inline-block;
                               padding:12px 22px;
                               background:#1769aa;color:#ffffff;
                               text-decoration:none;border-radius:5px;">
                                Reset Password
                            </a>
                        </p>

                        <p>This link expires in 15 minutes.</p>

                        <p>
                            If you did not request this,
                            please ignore this email.
                        </p>

                        <p>Regards,<br>Ksheera Team</p>
                    </div>
                `
            });

            if (result.error) {
                console.error("Resend Email Error:", result.error);

                await clearResetToken();

                return res.status(200).send(genericMessage);
            }

            console.log("Password reset email accepted by Resend.");

            return res.status(200).send(genericMessage);

        } catch (sendError) {
            console.error("Resend Sending Exception:", sendError);

            await clearResetToken();

            return res.status(200).send(genericMessage);
        }

    } catch (error) {
        console.error(
            "Collection Agent Forgot Password Error:",
            error
        );

        return res.status(500).send("Server Error");
    }
});
/* ==========================================================
   COLLECTION AGENT RESET PASSWORD - MASTER DATABASE
   ========================================================== */

// GET: Display reset-password page

/* ==========================================================
   COLLECTION AGENT RESET PASSWORD - MASTER DATABASE
   ========================================================== */

// GET: Display reset-password page
app.get("/collectionagentresetpassword", (req, res) => {
    try {
        const token = String(req.query.token || "");

        // Validate token format
        if (!/^[a-f0-9]{64}$/i.test(token)) {
            return res.status(400).send(
                "Invalid or expired password reset link."
            );
        }

        // Protect sensitive reset-token URL
        res.set({
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer"
        });

        return res.render("collectionagentresetpassword", {
            token
        });

    } catch (error) {
        console.error("Collection Agent reset page error:", error);

        return res.status(500).send(
            "Unable to load password reset page."
        );
    }
});


// POST: Validate token and update password
app.post("/collectionagentresetpassword", async (req, res) => {
    try {
        const { token, password, confirm_password } = req.body;

        // Validate input types
        if (
            typeof token !== "string" ||
            typeof password !== "string" ||
            typeof confirm_password !== "string"
        ) {
            return res.status(400).send(
                "All fields are required."
            );
        }

        // Validate token format
        if (!/^[a-f0-9]{64}$/i.test(token)) {
            return res.status(400).send(
                "Invalid or expired password reset link. Please request a new one."
            );
        }

        if (!password || !confirm_password) {
            return res.status(400).send(
                "All fields are required."
            );
        }

        if (password !== confirm_password) {
            return res.status(400).send(
                "Passwords do not match."
            );
        }

        // Password complexity validation
        const passwordValid =
            password.length >= 8 &&
            /[A-Z]/.test(password) &&
            /[a-z]/.test(password) &&
            /[0-9]/.test(password) &&
            /[^A-Za-z0-9]/.test(password);

        if (!passwordValid) {
            return res.status(400).send(
                "Password must contain at least 8 characters, uppercase, lowercase, number and special character."
            );
        }

        // Hash incoming token
        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        // Hash new password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Atomically validate token, update password,
        // and invalidate token in MASTER DATABASE
        const agent = await CollectionAgent.findOneAndUpdate(
            {
                resetPasswordToken: hashedToken,
                resetPasswordExpires: { $gt: new Date() }
            },
            {
                $set: {
                    password: hashedPassword,
                    passwordChangedAt: new Date()
                },
                $unset: {
                    resetPasswordToken: "",
                    resetPasswordExpires: ""
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!agent) {
            return res.status(400).send(
                "Invalid or expired password reset link. Please request a new one."
            );
        }

        console.log(
            "Collection Agent password reset completed successfully."
        );

        return res.status(200).send(
            "Password reset successfully."
        );

    } catch (error) {
        console.error(
            "Collection Agent Reset Password Error:",
            error
        );

        return res.status(500).send("Server Error");
    }
});
/* Farmer Login */
app.post("/farmerlogin", async (req, res) => {
    try {
        const { tenantId, username, password } = req.body;

        if (!tenantId || !username || !password) {
            return res.status(400).send("All fields are required.");
        }
        // Find tenant using Tenant ID
        const agent = await CollectionAgent.findOne({
            tenantId: tenantId.trim().toUpperCase()
        });

        if (!agent) {
            return res.send("Invalid Tenant ID.");
        }

        // Check tenant status
        if (agent.status !== "Active") {
            return res.send("Tenant account is inactive.");
        }

        // Connect to the tenant database
        const tenantModels = await getTenantConnection(
            agent.databaseName
        );

        const { Farmer } = tenantModels;

        // Find farmer only in this tenant
        const farmer = await Farmer.findOne({
            username: username.trim()
        });

        if (!farmer) {
            return res.send("Invalid Username or Password.");
        }

        // Verify password
        const isMatch = await bcrypt.compare(
            password,
            farmer.password
        );

        if (!isMatch) {
            return res.send("Invalid Username or Password.");
        }

        // Set farmer session
        req.session.farmer = farmer._id;
        req.session.tenantId = agent.tenantId;
        req.session.databaseName = agent.databaseName;
        req.session.role = "FARMER";

        res.redirect("/farmerdashboardmenu");

    } catch (error) {
        console.log("Farmer Login Error:", error);
        res.status(500).send("Server Error");
    }
});
/* Farmer Forgot Password */
app.post("/farmerforgotpassword", async (req, res) => {
  try {
    const { Farmer } = req.models;
    const { username, mobile } = req.body;

    const farmer = await Farmer.findOne({
      username: username.trim(),
      mobile: mobile.trim()
    });

    if (!farmer) {
      return res.send("Invalid Username or Mobile Number");
    }

    res.redirect(`/farmerresetpassword/${farmer._id}`);
  } catch (error) {
    console.log(error);
    res.status(500).send("Server Error");
  }
});

/* Farmer Reset Password */
app.get("/farmerresetpassword/:id", (req, res) => {
  res.render("farmerresetpassword", { id: req.params.id });
});

app.post("/farmerresetpassword/:id", async (req, res) => {
  try {
    const { Farmer } = req.models;
    const { password } = req.body;

    const hashedPassword = await bcrypt.hash(password, 10);
    await Farmer.findByIdAndUpdate(req.params.id, { password: hashedPassword });
    res.redirect("/farmerlogin");
  } catch (error) {
    console.log(error);
    res.status(500).send("Server Error");
  }
});
/*super admin login*/
/* ========================================================
   SUPER ADMIN PROTECTED ROUTES
   ======================================================== */

// Super Admin Authentication Middleware
function isSuperAdminLoggedIn(req, res, next) {

    if (!req.session.superAdmin) {
        return res.redirect("/super-admin/login");
    }

    next();
}

/* ========================================================
   SUPER ADMIN DASHBOARD
   ======================================================== */


app.get("/super-admin/dashboard", isSuperAdminLoggedIn, async (req, res) => {
    try {

        const view = req.query.view || "dashboard";

        // Fetch all tenant records
        const tenants = await CollectionAgent.find({})
            .sort({ createdAt: -1 })
            .lean();

        const latestTenants = tenants.slice(0, 5);

        // ==========================================
        // VIEW 1: COLLECTION AGENTS OF SELECTED TENANT
        // ==========================================
        if (view === "agents") {

            const tenantId = req.query.tenantId;

            if (!tenantId) {
                return res.redirect("/super-admin/dashboard?view=tenants");
            }

            const selectedTenant = tenants.find(
                tenant => tenant.tenantId === tenantId
            );

            if (!selectedTenant) {
                return res.status(404).send("Tenant not found");
            }

            const agents = await CollectionAgent.find({ tenantId })
                .sort({ createdAt: -1 })
                .lean();

            return res.render("admindashboard", {
                admin: req.session.superAdmin,
                view: "agents",
                tenants,
                latestTenants,
                selectedTenant,
                agents
            });
        }

        // ==========================================
        // VIEW 2: TENANT LIST
        // ==========================================
        if (view === "tenants") {

            return res.render("admindashboard", {
                admin: req.session.superAdmin,
                view: "tenants",
                tenants,
                latestTenants
            });
        }

        // ==========================================
        // VIEW 3: DEFAULT SUPER ADMIN DASHBOARD
        // ==========================================
        res.render("admindashboard", {
            admin: req.session.superAdmin,
            view: "dashboard",
            tenants,
            latestTenants,
            dashboard: {
                totalTenants: tenants.length,
                totalFarmers: 0,
                todayMilk: 0,
                todayRevenue: 0
            }
        });

    } catch (error) {
        console.error("Super Admin Dashboard Error:", error);
        res.status(500).send("Unable to load Super Admin Dashboard");
    }
});
// Super Admin / Collection Admin Login
/* ========================================================
   SUPER ADMIN LOGIN
   ======================================================== */

/* ========================================================
   SUPER ADMIN LOGIN
   ======================================================== */

app.post("/super-admin/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        // Master Super Admin database
        const masterDB = mongoose.connection.useDb("superadmin", {
            useCache: true
        });

        const SuperAdmin =
            masterDB.models.SuperAdmin ||
            masterDB.model("SuperAdmin", schemas.superAdminSchema);

        const admin = await SuperAdmin.findOne({
            email: email.trim().toLowerCase(),
            status: "Active"
        });

        console.log("Login Email:", email);
        console.log("Admin Found:", admin);

        if (!admin) {
            return res.send(`
                <script>
                    alert("Invalid Email");
                    window.location.href="/super-admin/login";
                </script>
            `);
        }

        const isMatch = await bcrypt.compare(password, admin.password);

        if (!isMatch) {
            return res.send(`
                <script>
                    alert("Invalid Password");
                    window.location.href="/super-admin/login";
                </script>
            `);
        }

        req.session.superAdmin = {
            id: admin._id,
            superAdminId: admin.superAdminId,
            name: admin.name,
            email: admin.email,
            role: admin.role
        };

        console.log("Super Admin Logged In:", admin.email);

        res.redirect("/super-admin/dashboard");

    } catch (error) {
        console.log("Super Admin Login Error:", error);
        res.status(500).send("Server Error");
    }
});
/* ========================================================
   COLLECTION AGENT PROTECTED ROUTES
   ======================================================== */

/* 👤 Collection Agent Profile Route */
app.get("/agent/profile", isAgentLoggedIn, async (req, res) => {
    try {
        // Login stores this ID from the GLOBAL CollectionAgent
        const { CollectionAgent } = require("./mongodb");

        const agent = await CollectionAgent
            .findById(req.session.agent)
            .lean();

        if (!agent) {
            console.log("PROFILE: GLOBAL AGENT NOT FOUND");
            return res.status(404).send("Collection Agent not found");
        }

        console.log("PROFILE AGENT FOUND:", agent.username);

        res.render("collectionagentprofile", { agent });

    } catch (error) {
        console.log("PROFILE ERROR:", error);
        res.status(500).send("Error loading profile page");
    }
});

/* 📊 Collection Agent Dashboard Menu Route */
app.get("/collectionagentdashboardmenu", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection } = req.models;
const { CollectionAgent } = require("./mongodb");
    console.log("Farmer Model:", !!Farmer);
    console.log("MilkCollection Model:", !!MilkCollection);

    console.log("Step 1");
    const agentDetails = await CollectionAgent.findById(req.session.agent).lean();
    console.log("Step 2");
    const totalFarmersCount = await Farmer.countDocuments({});
    console.log("Step 3");

    // Today's date range
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    // Session-wise statistics
    const morningStats = await MilkCollection.aggregate([
      {
        $match: {
    session: "Morning",
    createdAt: {
        $gte: startOfToday,
        $lte: endOfToday
    }
}
      },
      {
        $group: {
          _id: null,
          milk: { $sum: "$liters" },
          amount: { $sum: "$totalAmount" },
          farmersCount: { $addToSet: "$farmerId" }
        }
      }
    ]);
    console.log("Step 4");

    // ======================================================
// TODAY'S TOTAL MILK & AMOUNT (Tenant Database)
// ======================================================

const stats = await MilkCollection.aggregate([
  {
    $match: {
      createdAt: {
        $gte: startOfToday,
        $lte: endOfToday
      }
    }
  },
  {
    $group: {
      _id: null,
      totalMilk: {
        $sum: "$liters"
      },
      totalAmount: {
        $sum: "$totalAmount"
      }
    }
  }
]);
console.log("Step 5");

    const eveningStats = await MilkCollection.aggregate([
      {
        $match: {
    session: "Evening",
    createdAt: {
        $gte: startOfToday,
        $lte: endOfToday
    }
}
      },
      {
        $group: {
          _id: null,
          milk: { $sum: "$liters" },
          amount: { $sum: "$totalAmount" },
          farmersCount: { $addToSet: "$farmerId" }
        }
      }
    ]);
    console.log("Step 6");

    const dashboardData = {

    // ======================================================
    // TENANT DETAILS (NEW)
    // ======================================================
    tenantName: agentDetails.tenantName,
    tenantId: agentDetails.tenantId,
    centerName: agentDetails.centerName,
    village: agentDetails.village,

    // ======================================================
    // COLLECTION AGENT DETAILS
    // ======================================================
    agent: agentDetails,

    // ======================================================
    // DASHBOARD STATISTICS
    // ======================================================
    totalFarmers: totalFarmersCount,

    totalMilk:
        stats && stats[0]
            ? stats[0].totalMilk.toFixed(2)
            : "0.00",

    totalAmount:
        stats && stats[0]
            ? stats[0].totalAmount.toFixed(2)
            : "0.00",

    morningMilk:
        morningStats && morningStats[0]
            ? morningStats[0].milk.toFixed(2)
            : "0.00",

    morningAmount:
        morningStats && morningStats[0]
            ? morningStats[0].amount.toFixed(2)
            : "0.00",

    morningFarmers:
        morningStats && morningStats[0]
            ? morningStats[0].farmersCount.length
            : 0,

    eveningMilk:
        eveningStats && eveningStats[0]
            ? eveningStats[0].milk.toFixed(2)
            : "0.00",

    eveningAmount:
        eveningStats && eveningStats[0]
            ? eveningStats[0].amount.toFixed(2)
            : "0.00",

    eveningFarmers:
        eveningStats && eveningStats[0]
            ? eveningStats[0].farmersCount.length
            : 0

};

    dashboardData.alert = req.session.alert || null;
delete req.session.alert;

res.render("collectionagentdashboardmenu", dashboardData);
    console.log("Step 7");
  } catch (error) {
    console.log(error);
    res.status(500).send("Dashboard Error");
  }
});
//data per tenant relating farmer routes//
// ==========================================================
// COLLECTION AGENT → FARMER MANAGEMENT PAGE
// ==========================================================

app.get("/farmermanagement", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer } = req.models;
        const { CollectionAgent } = require("./mongodb");

        const agent = await CollectionAgent
            .findById(req.session.agent)
            .lean();

        const farmers = await Farmer.find()
            .sort({ createdAt: -1 })
            .lean();

        res.render("farmer", {

            agent,

            tenantName: agent.tenantName,
            tenantId: agent.tenantId,
            centerName: agent.centerName,
            village: agent.village,

            totalFarmers: farmers.length,

            farmers

        });

    } catch (error) {

        console.log("Farmer Dashboard Error:", error);

        res.status(500).send("Farmer Dashboard Error");

    }

});
// ==========================================================
// COLLECTION AGENT → CREATE FARMER
// ==========================================================

app.post("/farmer/create", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer } = req.models;

        const {
            farmerName,
            mobile,
            village,
            gender,
            cattleType
        } = req.body;

        // Duplicate Mobile Check
        const farmerExists = await Farmer.findOne({
            mobile: mobile.trim()
        });

        if (farmerExists) {
            return res.send("Farmer Mobile Already Exists.");
        }

        const newFarmer = new Farmer({

            farmerName: farmerName.trim(),

            mobile: mobile.trim(),

            village: village.trim(),

            gender,

            cattleType

        });

        await newFarmer.save();

        console.log("Farmer Created:", farmerName);

        res.redirect("/farmermanagement");

    } catch (error) {

        console.log("Create Farmer Error:", error);

        res.status(500).send("Unable To Create Farmer");

    }

});
// ==========================================================
// COLLECTION AGENT → EDIT FARMER PAGE
// ==========================================================

app.get("/farmer/edit/:id", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer } = req.models;

        const farmer = await Farmer.findById(req.params.id).lean();

        if (!farmer) {
            return res.send("Farmer Not Found.");
        }

        res.render("editfarmer", {

            farmer

        });

    } catch (error) {

        console.log("Edit Farmer Error:", error);

        res.status(500).send("Edit Farmer Error");

    }

});
// ==========================================================
// COLLECTION AGENT → UPDATE FARMER
// ==========================================================

app.post("/farmer/update/:id", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer } = req.models;

        const {
            farmerName,
            mobile,
            village,
            gender,
            cattleType
        } = req.body;

        await Farmer.findByIdAndUpdate(
            req.params.id,
            {

                farmerName: farmerName.trim(),

                mobile: mobile.trim(),

                village: village.trim(),

                gender,

                cattleType

            },
            { new: true }
        );

        res.redirect("/farmermanagement");

    } catch (error) {

        console.log("Update Farmer Error:", error);

        res.status(500).send("Update Farmer Error");

    }

});
// ==========================================================
// COLLECTION AGENT → DELETE FARMER
// ==========================================================

app.get("/farmer/delete/:id", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer } = req.models;

        await Farmer.findByIdAndDelete(req.params.id);

        res.redirect("/farmermanagement");

    } catch (error) {

        console.log("Delete Farmer Error:", error);

        res.status(500).send("Delete Farmer Error");

    }

});
// ==========================================================
// COLLECTION AGENT → SEARCH FARMER
// ==========================================================

app.get("/farmer/search", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer } = req.models;
        const { CollectionAgent } = require("./mongodb");

        const agent = await CollectionAgent
            .findById(req.session.agent)
            .lean();

        const keyword = req.query.keyword || "";

        const farmers = await Farmer.find({

            $or: [

                {
                    farmerName: {
                        $regex: keyword,
                        $options: "i"
                    }
                },

                {
                    mobile: {
                        $regex: keyword,
                        $options: "i"
                    }
                },

                {
                    village: {
                        $regex: keyword,
                        $options: "i"
                    }
                }

            ]

        }).lean();

        res.render("farmermanagement", {

            agent,

            tenantName: agent.tenantName,
            tenantId: agent.tenantId,
            centerName: agent.centerName,
            village: agent.village,

            totalFarmers: farmers.length,

            farmers,

            search: keyword

        });

    } catch (error) {

        console.log("Search Farmer Error:", error);

        res.status(500).send("Search Farmer Error");

    }

});
//milk collection routes for renant database//
// ==========================================================
// COLLECTION AGENT → MILK COLLECTION DASHBOARD
// ==========================================================

// ==========================================================
// COLLECTION AGENT → MILK COLLECTION DASHBOARD
// ==========================================================

app.get("/milkcollection", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer, MilkCollection } = req.models;
        const { CollectionAgent } = require("./mongodb");

        // Logged-in Collection Agent (Master DB)
        const agent = await CollectionAgent
            .findById(req.session.agent)
            .lean();

        // Farmer Dropdown (Tenant DB)
        const farmers = await Farmer.find()
            .sort({ name: 1 }) // or farmerName if your Farmer schema uses that field
            .lean();
const lastDefaults = req.session.lastMilkEntryDefaults || {};

farmers.forEach(farmer => {
    farmer.isLastSelected =
        String(farmer._id) === String(lastDefaults.farmerId);
});
        // Today's Date
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);

        // Today's Milk Collections
        const collections = await MilkCollection.find({
            createdAt: {
                $gte: startOfToday,
                $lte: endOfToday
            }
        })
        .sort({ createdAt: -1 })
        .lean();

        // ======================================================
        // TODAY'S DASHBOARD SUMMARY
        // ======================================================

        const dashboard = await MilkCollection.aggregate([
            {
                $match: {
                    createdAt: {
                        $gte: startOfToday,
                        $lte: endOfToday
                    }
                }
            },
            {
                $group: {
                    _id: null,
                    totalMilk: { $sum: "$liters" },
                    totalAmount: { $sum: "$totalAmount" },
                    totalEntries: { $sum: 1 }
                }
            }
        ]);

        // ======================================================
        // RENDER PAGE
        // ======================================================

        res.render("collections", {
            // Logged-in Agent Details
            agent,

            tenantName: agent.tenantName,
            tenantId: agent.tenantId,
            centerName: agent.centerName,
            village: agent.village,

            // Farmer Dropdown
            farmers,

            // Today's Collection History
            collections,

            // Dashboard Cards
            dashboard: dashboard[0] || {
                totalMilk: 0,
                totalAmount: 0,
                totalEntries: 0
            },
            // Last successful milk entry selections
lastMilkEntryDefaults: req.session.lastMilkEntryDefaults || {},

        });

    } catch (error) {

        console.log("Milk Collection Dashboard Error:", error);

        res.status(500).send("Milk Collection Dashboard Error");

    }

});
// ==========================================================
// COLLECTION AGENT → CREATE MILK COLLECTION ENTRY
// ==========================================================

app.post("/milkcollection/create", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer, MilkCollection, FarmerLedger } = req.models;

        const {
    farmerId,
    session,
    milkType,
    readingSource,
    calcMethod,
    liters,
    fat,
    snf,
    rate,
    fatPrice,
    snfPrice,
    manualRate,
    collectionDate
} = req.body;
const selectedCollectionDate = collectionDate
    ? new Date(`${collectionDate}T00:00:00.000Z`)
    : new Date();

if (Number.isNaN(selectedCollectionDate.getTime())) {
    return res.status(400).send("Invalid Collection Date.");
}
        // Farmer Validation
        const farmer = await Farmer.findById(farmerId);

        if (!farmer) {
            return res.send("Farmer Not Found.");
        }

        // Amount Calculation
        const numericLiters = Number(liters);

const numericManualRate = Number(manualRate);

const totalAmount =
    calcMethod === "manualRate"
        ? numericLiters * numericManualRate
        : numericLiters * Number(rate);
        if (
    !Number.isFinite(numericLiters) ||
    numericLiters <= 0
) {
    return res.status(400).send("Invalid milk quantity.");
}

if (
    calcMethod === "manualRate" &&
    (!Number.isFinite(numericManualRate) || numericManualRate <= 0)
) {
    return res.status(400).send("Please enter a valid manual rate.");
}
        // Save Milk Entry
        const newCollection = new MilkCollection({

    // ============================================
    // Collection Agent (Logged-in Tenant Agent)
    // ============================================
    collectionAgent: req.session.agent,

    // ============================================
    // Farmer Snapshot
    // ============================================
    farmerId: farmer._id,

    // Farmer auto ID (FR-000001 etc.)
    farmerCode: farmer.farmerId,

    // Farmer Name
    farmerName: farmer.name,

    // Farmer Village
    village: farmer.village,

    // ============================================
    // Milk Collection Details
    // ============================================
    session,

    milkType,

    readingSource,

    calcMethod,

    liters: Number(liters),

    fat: Number(fat),

    snf: Number(snf),

    // ============================================
    // Rate Details
    // ============================================
    rate: calcMethod === "manualRate"
    ? Number(manualRate)
    : Number(rate),

fatPrice: Number(fatPrice || 0),

snfPrice: Number(snfPrice || 0),

manualRate: calcMethod === "manualRate"
    ? Number(manualRate)
    : 0,

totalAmount: Number(totalAmount),

collectionDate: selectedCollectionDate
});

await newCollection.save();

// ============================================
// FARMER LEDGER ENTRY (Milk Collection Credit)
// ============================================

// Prevent duplicate ledger for same milk collection
const ledgerExists = await FarmerLedger.findOne({
    referenceId: newCollection._id,
    transactionType: "Milk Collection"
});

if (!ledgerExists) {

    const previousBalance = await FarmerLedger
        .findOne({ farmerId: newCollection.farmerId })
        .sort({ transactionDate: -1, createdAt: -1 });

    const currentBalance =
        (previousBalance?.balance || 0) +
        newCollection.totalAmount;

    await FarmerLedger.create({
        farmerId: newCollection.farmerId,
        transactionType: "Milk Collection",
        referenceId: newCollection._id,
        description: `${newCollection.session} Milk Collection`,
        credit: newCollection.totalAmount,
        debit: 0,
        balance: currentBalance,
        transactionDate: newCollection.collectionDate
    });

}
await recalculateFarmer(newCollection.farmerId, req.models);

// Remember selections only after successful entry
req.session.lastMilkEntryDefaults = {
    farmerId: String(farmer._id),
    session: session,
    milkType: milkType,
    calcMethod: calcMethod,
    manualEntry: req.body.manualEntry === "on",
    collectionDate: selectedCollectionDate.toISOString().slice(0, 10)
};

console.log("Milk Entry Added:", farmer.name);

res.redirect("/milkcollection");

    } catch (error) {

        console.log("Create Milk Collection Error:", error);

        res.status(500).send("Unable To Save Milk Collection");

    }

});
// ==========================================================
// COLLECTION AGENT → EDIT MILK COLLECTION PAGE
// ==========================================================

// ==========================================================
// COLLECTION AGENT → EDIT MILK COLLECTION
// TENANT-SAFE (DB PER TENANT)
// ==========================================================

app.get("/milkcollection/edit/:id", isAgentLoggedIn, async (req, res) => {
    try {
        const { Farmer, MilkCollection } = req.models;

        // Validate collection ID
        const ObjectId = MilkCollection.db.base.Types.ObjectId;

        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).send("Invalid Milk Collection ID.");
        }

        // Get collection from the logged-in tenant database
        const collection = await MilkCollection
            .findById(req.params.id)
            .lean();

        if (!collection) {
            return res.status(404).send("Milk Collection Not Found.");
        }

        // Get farmers from the same tenant database
        const farmers = await Farmer.find()
            .sort({ name: 1 })
            .lean();

        // Match ObjectId with farmer _id safely
        const selectedFarmerId = collection.farmerId
            ? String(collection.farmerId)
            : "";

        const farmersForView = farmers.map(farmer => ({
            ...farmer,
            isSelected:
                String(farmer._id) === selectedFarmerId
        }));

        // Format date for HTML date input
        if (collection.collectionDate) {
            collection.collectionDate = new Date(
                collection.collectionDate
            ).toISOString().slice(0, 10);
        }

        // Load collection history from this tenant
        const collections = await MilkCollection.find()
            .sort({ collectionDate: -1 })
            .lean();

        return res.render("collections", {
            collection,
            farmers: farmersForView,
            collections,

            tenantId: req.session.tenantId,
            tenantName: req.session.tenantName,
            centerName: req.session.centerName,
            village: req.session.village,
            agent: req.session.agent
        });

    } catch (error) {
        console.error("Edit Milk Collection Error:", error);
        return res.status(500).send("Edit Milk Collection Error");
    }
});
// ==========================================================
// COLLECTION AGENT → GET FARMER DETAILS
// TENANT-SAFE API (DB PER TENANT)
// Used for Farmer Details Popup
// ==========================================================

app.get("/api/farmers/:id", isAgentLoggedIn, async (req, res) => {
    try {
        const { Farmer } = req.models;

        // Validate Farmer ID
        const ObjectId = Farmer.db.base.Types.ObjectId;

        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Farmer ID"
            });
        }

        // Fetch farmer only from the logged-in tenant database
        const farmer = await Farmer.findById(req.params.id)
            .select("farmerId name mobile village address")
            .lean();

        if (!farmer) {
            return res.status(404).json({
                success: false,
                message: "Farmer Not Found"
            });
        }

        return res.status(200).json({
            success: true,
            farmer
        });

    } catch (error) {
        console.error("Get Farmer Details Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch farmer details"
        });
    }
});
// ==========================================================
// COLLECTION AGENT → UPDATE MILK COLLECTION
// ==========================================================

// ==========================================================
// COLLECTION AGENT → UPDATE MILK COLLECTION
// TENANT-SAFE ROUTE (DB PER TENANT)
// ==========================================================


app.post("/milkcollection/update/:id", isAgentLoggedIn, async (req, res) => {
    try {
        // Get models from the logged-in tenant's database
        const { Farmer, MilkCollection, FarmerLedger } = req.models;
        const {
            farmerId,
            session,
            calcMethod,
            liters,
            fat,
            snf,
            rate,
            manualRate
        } = req.body;

        // Validate MongoDB IDs
        const ObjectId = Farmer.db.base.Types.ObjectId;

        if (
            !ObjectId.isValid(req.params.id) ||
            !ObjectId.isValid(farmerId)
        ) {
            return res.status(400).send("Invalid Collection or Farmer ID.");
        }

        // Find collection only in the current tenant database
        const collection = await MilkCollection.findById(req.params.id);

        if (!collection) {
            return res.status(404).send("Milk Collection Not Found.");
        }

        const selectedCalcMethod =
            calcMethod || collection.calcMethod || "fatBased";

        // Validate required fields
        if (
            !session ||
            liters === "" || liters == null ||
            fat === "" || fat == null ||
            snf === "" || snf == null ||
            (
                selectedCalcMethod === "manualRate"
                    ? manualRate === "" || manualRate == null
                    : rate === "" || rate == null
            )
        ) {
            return res.status(400).send("All fields are required.");
        }

        const numericLiters = Number(liters);
        const numericFat = Number(fat);
        const numericSnf = Number(snf);

        const numericRate =
            selectedCalcMethod === "manualRate"
                ? Number(manualRate)
                : Number(rate);

        if (
            !Number.isFinite(numericLiters) ||
            !Number.isFinite(numericFat) ||
            !Number.isFinite(numericSnf) ||
            !Number.isFinite(numericRate) ||
            numericLiters <= 0 ||
            numericFat < 0 ||
            numericSnf < 0 ||
            numericRate < 0 ||
            (
                selectedCalcMethod === "manualRate" &&
                numericRate <= 0
            )
        ) {
            return res.status(400).send("Invalid milk collection values.");
        }

        // Find farmer only in the current tenant database
        const farmer = await Farmer.findById(farmerId);

        if (!farmer) {
            return res.status(404).send("Farmer Not Found.");
        }

        // Keep the old farmer ID for ledger recalculation
        const oldFarmerId = String(collection.farmerId);

        // Calculate total amount
        const totalAmount = numericLiters * numericRate;

        // Update collection fields
        collection.farmerId = farmer._id;
        collection.farmerCode = farmer.farmerId;
        collection.farmerName = farmer.name;
        collection.village = farmer.village;

        collection.session = session;
        collection.liters = numericLiters;
        collection.fat = numericFat;
        collection.snf = numericSnf;

        collection.calcMethod = selectedCalcMethod;
        collection.rate = numericRate;
        collection.manualRate =
            selectedCalcMethod === "manualRate"
                ? numericRate
                : 0;

        collection.totalAmount = totalAmount;

        // Save within the current tenant database
        await collection.save();
        // Update the existing FarmerLedger entry
const ledgerEntry = await FarmerLedger.findOne({
    referenceId: String(collection._id),
    transactionType: "Milk Collection"
});

if (ledgerEntry) {
    ledgerEntry.farmerId = farmer._id;
    ledgerEntry.credit = totalAmount;
    ledgerEntry.debit = 0;
    ledgerEntry.description = `${session} Milk Collection`;
    ledgerEntry.transactionDate = collection.collectionDate;

    await ledgerEntry.save();
} else {
    // Create ledger entry if it does not exist
    await FarmerLedger.create({
        farmerId: farmer._id,
        transactionType: "Milk Collection",
        referenceId: String(collection._id),
        description: `${session} Milk Collection`,
        credit: totalAmount,
        debit: 0,
        balance: 0,
        transactionDate: collection.collectionDate
    });
}
// Recalculate FarmerLedger running balances
async function recalculateLedgerBalance(farmerId) {
    const ledgerEntries = await FarmerLedger.find({ farmerId })
        .sort({ transactionDate: 1, createdAt: 1 });

    let runningBalance = 0;

    for (const entry of ledgerEntries) {
        runningBalance +=
            Number(entry.credit || 0) -
            Number(entry.debit || 0);

        await FarmerLedger.updateOne(
            { _id: entry._id },
            { $set: { balance: runningBalance } }
        );
    }
}
        // Recalculate balances for old and new farmers
        const farmerIdsToRecalculate = [
            ...new Set([
                oldFarmerId,
                String(farmer._id)
            ])
        ];

        for (const id of farmerIdsToRecalculate) {
    await recalculateFarmer(id, req.models);
    await recalculateLedgerBalance(id);
}

        console.log("Milk Collection Updated:", collection._id);

        return res.redirect("/milkcollection");

    } catch (error) {
        console.error("Update Milk Collection Error:", error);
        return res.status(500).send("Update Milk Collection Error");
    }
});
// ==========================================================
// COLLECTION AGENT → DELETE MILK COLLECTION
// ==========================================================



app.post("/milkcollection/delete/:id", isAgentLoggedIn, async (req, res) => {
    try {
        const { MilkCollection, FarmerLedger } = req.models;

        // Validate Collection ID
        const ObjectId = MilkCollection.db.base.Types.ObjectId;

        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).send("Invalid Milk Collection ID");
        }

        const collection = await MilkCollection.findById(req.params.id);

        if (!collection) {
            return res.status(404).send("Milk Collection Not Found");
        }

        const farmerId = collection.farmerId;

        // Delete Milk Collection
        await MilkCollection.findByIdAndDelete(req.params.id);

        // Delete corresponding FarmerLedger entry
        await FarmerLedger.findOneAndDelete({
            farmerId,
            referenceId: collection._id,
            transactionType: "Milk Collection"
        });

        // Recalculate remaining ledger balances
        const ledgerEntries = await FarmerLedger.find({
            farmerId
        }).sort({
            transactionDate: 1,
            createdAt: 1
        });

        let runningBalance = 0;

        for (const entry of ledgerEntries) {
            runningBalance +=
                Number(entry.credit || 0) -
                Number(entry.debit || 0);

            await FarmerLedger.updateOne(
                { _id: entry._id },
                { $set: { balance: runningBalance } }
            );
        }

        // Recalculate farmer totals
        await recalculateFarmer(farmerId, req.models);

        console.log("Milk Collection Deleted:", collection._id);

        return res.redirect("/milkcollection");

    } catch (error) {
        console.error("Delete Milk Collection Error:", error);
        return res.status(500).send("Delete Milk Collection Error");
    }
});
// ==========================================================
// COLLECTION AGENT → SEARCH MILK COLLECTION
// ==========================================================

app.get("/milkcollection/search", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer, MilkCollection } = req.models;
        const { CollectionAgent } = require("./mongodb");

        const agent = await CollectionAgent.findById(req.session.agent).lean();

        const farmers = await Farmer.find().sort({ name: 1 }).lean();
        const { session, fromDate, toDate } = req.query;

        const filter = {};

        // Session Filter
        if (session && session !== "All") {
            filter.session = session;
        }

        // Date Filter
        if (fromDate && toDate) {

            filter.createdAt = {
                $gte: new Date(fromDate),
                $lte: new Date(toDate + "T23:59:59")
            };

        }

        const collections = await MilkCollection.find(filter)
            .sort({ createdAt: -1 })
            .lean();

        const summary = await MilkCollection.aggregate([
            { $match: filter },
            {
                $group: {
                    _id: null,
                    totalMilk: { $sum: "$liters" },
                    totalAmount: { $sum: "$totalAmount" },
                    totalEntries: { $sum: 1 }
                }
            }
        ]);

        res.render("collections", {

            agent,

            tenantName: agent.tenantName,
            tenantId: agent.tenantId,
            centerName: agent.centerName,
            village: agent.village,

            farmers,

            collections,

            dashboard: summary[0] || {
                totalMilk: 0,
                totalAmount: 0,
                totalEntries: 0
            },

            filter: {
                session,
                fromDate,
                toDate
            }

        });

    } catch (error) {

        console.log("Milk Search Error:", error);

        res.status(500).send("Milk Search Error");

    }

});
// ======================================================
// FARMER LEDGER STATEMENT
// ======================================================

app.get("/agent/farmer-ledger/:farmerId", isAgentLoggedIn, async (req, res) => {

    try {

        const { Farmer, FarmerLedger } = req.models;

        const farmerId = req.params.farmerId;

        const farmer = await Farmer.findById(farmerId);

        if (!farmer) {
            return res.send("Farmer not found.");
        }

        const ledgerEntries = await FarmerLedger.find({
            farmerId
        }).sort({
            transactionDate: -1,
            createdAt: -1
        });

        const summary = ledgerEntries.reduce((acc, item) => {

            acc.totalCredit += item.credit || 0;
            acc.totalDebit += item.debit || 0;

            return acc;

        }, {
            totalCredit: 0,
            totalDebit: 0
        });

        summary.balance =
            summary.totalCredit - summary.totalDebit;

        res.render("farmer-ledger", {

            farmer,
            ledgerEntries,
            summary,
            agent: req.session.agent

        });

    } catch (error) {

        console.log("Farmer Ledger Error:", error);

        res.status(500).send("Unable to load farmer ledger.");

    }

});


/* =========================================
   FARMER LEDGER - TENANT-SPECIFIC API
========================================= */

app.get("/api/farmer-ledger", isAgentLoggedIn, async (req, res) => {

    try {

        // Get models from the authenticated tenant database
        const { Farmer, MilkCollection, Payment } = req.models;

        const { farmer: searchInput, fromDate, toDate } = req.query;

        // Validate farmer search
        if (!searchInput || !searchInput.trim()) {
            return res.status(400).json({
                success: false,
                message: "Farmer ID or Name is required"
            });
        }

        // Handle datalist values: FRM0001 - Farmer Name
        const searchValue = searchInput.split(" - ")[0].trim();

        // Escape special regex characters
        const escapedSearch = searchValue.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
        );

        // Find farmer inside current tenant
        const farmer = await Farmer.findOne({
            $or: [
                { farmerId: searchValue },
                { name: new RegExp(escapedSearch, "i") }
            ]
        }).lean();

        if (!farmer) {
            return res.status(404).json({
                success: false,
                message: "Farmer not found"
            });
        }

        // ======================================
        // FARMER ID MATCHING
        // ======================================

        const farmerIdPath = MilkCollection.schema.path("farmerId");

        let farmerQuery = {};

        if (farmerIdPath && farmerIdPath.instance === "ObjectId") {

            farmerQuery.farmerId = farmer._id;

        } else {

            const farmerIds = [
                farmer.farmerId,
                farmer._id.toString()
            ].filter(Boolean);

            farmerQuery.farmerId = {
                $in: [...new Set(farmerIds)]
            };
        }

        // ======================================
        // DATE FILTER
        // ======================================

        if (fromDate || toDate) {

            const dateFilter = {};

            if (fromDate) {

                const startDate = new Date(`${fromDate}T00:00:00`);

                if (isNaN(startDate.getTime())) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid From Date"
                    });
                }

                dateFilter.$gte = startDate;
            }

            if (toDate) {

                const endDate = new Date(`${toDate}T00:00:00`);

                if (isNaN(endDate.getTime())) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid To Date"
                    });
                }

                // Exclusive next-day boundary
                endDate.setDate(endDate.getDate() + 1);

                dateFilter.$lt = endDate;
            }

            if (
                fromDate &&
                toDate &&
                fromDate > toDate
            ) {
                return res.status(400).json({
                    success: false,
                    message: "From Date cannot be greater than To Date"
                });
            }

            farmerQuery.collectionDate = dateFilter;
        }

        // ======================================
        // FETCH MILK COLLECTIONS
        // ======================================

        const ledgerEntries = await MilkCollection.find(
            farmerQuery
        )
        .sort({
            collectionDate: -1,
            createdAt: -1
        })
        .lean();

        // ======================================
        // INITIALIZE SUMMARY
        // ======================================

        const summary = {

            totalLiters: 0,
            grossAmount: 0,

            totalAdvance: 0,
            bonusAmount: 0,
            deductionAmount: 0,
            netPayable: 0,
            paidAmount: 0,
            netBalance: 0,

            morningMilk: 0,
            morningAmount: 0,

            eveningMilk: 0,
            eveningAmount: 0

        };

        // ======================================
        // MILK COLLECTION SUMMARY
        // ======================================

        ledgerEntries.forEach(item => {

            const liters = Number(item.liters) || 0;
            const amount = Number(item.totalAmount) || 0;

            const session = String(item.session || "")
                .trim()
                .toLowerCase();

            summary.totalLiters += liters;
            summary.grossAmount += amount;

            if (session === "morning") {

                summary.morningMilk += liters;
                summary.morningAmount += amount;

            } else if (session === "evening") {

                summary.eveningMilk += liters;
                summary.eveningAmount += amount;

            }

        });

        // ======================================
        // PAYMENT SUMMARY
        // ======================================

        const payment = await Payment.findOne({
            farmerId: farmer._id
        }).lean();

        if (payment) {

            summary.totalAdvance =
                Number(payment.advanceAmount) || 0;

            summary.bonusAmount =
                Number(payment.bonusAmount) || 0;

            summary.deductionAmount =
                Number(payment.deductionAmount) || 0;

            summary.paidAmount =
    Number(payment.paidAmount) || 0;
        }
        // ======================================
// CALCULATE NET PAYABLE AND NET BALANCE
// ======================================

summary.netPayable =
    summary.grossAmount +
    summary.bonusAmount -
    summary.totalAdvance -
    summary.deductionAmount;

summary.netBalance =
    summary.netPayable - summary.paidAmount;

        // ======================================
        // API RESPONSE
        // ======================================

        return res.json({

            success: true,

            farmer: {
                farmerId: farmer.farmerId,
                name: farmer.name,
                mobile: farmer.mobile,
                preferredMilkType: farmer.preferredMilkType,
                bankAccount: farmer.bankAccount
            },

            summary,

            ledgerEntries

        });

    } catch (error) {

        console.error("Farmer Ledger API Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch farmer ledger"
        });

    }

});



/* Dashboard Stats API */
app.get("/api/dashboard-stats", isAgentLoggedIn, async (req, res) => {
    try {
        const { MilkCollection } = req.models;
        const { fromDate, toDate } = req.query;

        if (!MilkCollection) {
            throw new Error("MilkCollection model unavailable");
        }

        const datePattern = /^\d{4}-\d{2}-\d{2}$/;

        function isValidDate(value) {
            if (!datePattern.test(value)) return false;

            const [year, month, day] = value.split("-").map(Number);
            const date = new Date(Date.UTC(year, month - 1, day));

            return date.getUTCFullYear() === year &&
                date.getUTCMonth() === month - 1 &&
                date.getUTCDate() === day;
        }

        // Build tenant-specific collection filter
        const filter = {};

        // Apply date filter only when both dates are provided
        if (fromDate && toDate) {

            if (
                !isValidDate(fromDate) ||
                !isValidDate(toDate) ||
                fromDate > toDate
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid date range."
                });
            }

            // India timezone boundaries
            const startDate = new Date(
                `${fromDate}T00:00:00+05:30`
            );

            const endDate = new Date(
                `${toDate}T00:00:00+05:30`
            );

            endDate.setUTCDate(endDate.getUTCDate() + 1);

            filter.createdAt = {
                $gte: startDate,
                $lt: endDate
            };

        } else if (fromDate || toDate) {

            return res.status(400).json({
                success: false,
                message: "Both dates are required."
            });
        }

        // Fetch collections from the current tenant database
        const collections = await MilkCollection.find(filter).lean();

        const stats = {
            totalMilk: 0,
            totalAmount: 0,
            totalFarmers: 0,

            morningMilk: 0,
            morningAmount: 0,
            morningFarmers: 0,

            eveningMilk: 0,
            eveningAmount: 0,
            eveningFarmers: 0
        };

        const totalFarmerSet = new Set();
        const morningSet = new Set();
        const eveningSet = new Set();

        collections.forEach(item => {

            const farmerId = item.farmerId?.toString();
            const liters = Number(item.liters) || 0;
            const amount = Number(item.totalAmount) || 0;

            const session = String(item.session || "")
                .trim()
                .toLowerCase();

            // Overall totals
            stats.totalMilk += liters;
            stats.totalAmount += amount;

            if (farmerId) {
                totalFarmerSet.add(farmerId);
            }

            // Morning totals
            if (session === "morning") {
                stats.morningMilk += liters;
                stats.morningAmount += amount;

                if (farmerId) {
                    morningSet.add(farmerId);
                }
            }

            // Evening totals
            if (session === "evening") {
                stats.eveningMilk += liters;
                stats.eveningAmount += amount;

                if (farmerId) {
                    eveningSet.add(farmerId);
                }
            }
        });

        stats.totalFarmers = totalFarmerSet.size;
        stats.morningFarmers = morningSet.size;
        stats.eveningFarmers = eveningSet.size;

        return res.json({
            success: true,
            stats
        });

    } catch (error) {

        console.error("Dashboard Stats API Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch dashboard statistics."
        });
    }
});

/* 🚜 Farmers Management */
app.get("/agent/farmers", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer } = req.models;
    const farmers = await Farmer.find().sort({ createdAt: -1 });
    res.render("farmer", { farmers });
  } catch (error) {
    console.log(error);
    res.status(500).send("Server Error fetching farmers");
  }
});

/* ➕ Save Farmer */
app.post("/agent/farmers", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer } = req.models;

    const {
      name,
      username,
      password,
      mobile,
      village,
      preferredMilkType
    } = req.body;

    // Check whether username already exists
    const existingFarmer = await Farmer.findOne({ username });

    if (existingFarmer) {
      return res.send("Username already exists");
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create farmer
    // farmerId is generated automatically by Farmer schema
    await Farmer.create({
      name,
      username,
      password: hashedPassword,
      mobile,
      village,
      preferredMilkType,
      status: "Active"
    });

    res.redirect("/agent/farmers");

  } catch (error) {
    console.log(error);
    res.status(500).send("Unable to Create Farmer");
  }
});
/* ✏️ Edit Farmer Form */
app.get("/agent/edit-farmer/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer } = req.models;
    const farmer = await Farmer.findById(req.params.id);
    const farmers = await Farmer.find().sort({ createdAt: -1 });
    res.render("farmer", { farmer, farmers });
  } catch (error) {
    console.log(error);
    res.status(500).send("Server Error");
  }
});

/* 🔄 Update Farmer */

app.post("/agent/update-farmer/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer } = req.models;

    const {
      name,
      username,
      password,
      mobile,
      village,
      preferredMilkType
    } = req.body;

    // Find existing farmer
    const farmer = await Farmer.findById(req.params.id);

    if (!farmer) {
      return res.status(404).send("Farmer not found");
    }

    // Check duplicate username, excluding the current farmer
    const existingFarmer = await Farmer.findOne({
      username: username.trim(),
      _id: { $ne: farmer._id }
    });

    if (existingFarmer) {
      return res.send("Username already exists");
    }

    // Update farmer details
    farmer.name = name.trim();
    farmer.username = username.trim();
    farmer.mobile = mobile.trim();
    farmer.village = village.trim();
    farmer.preferredMilkType = preferredMilkType;

    // Update password only when a new password is entered
    if (password && password.trim() !== "") {
      farmer.password = await bcrypt.hash(password, 10);
    }

    await farmer.save();

    res.redirect("/agent/farmers");

  } catch (error) {
    console.log("Update Farmer Error:", error);
    res.status(500).send("Update Error");
  }
});

/* 🗑 Delete Farmer */
app.get("/agent/delete-farmer/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection, Payment } = req.models;

    const collections = await MilkCollection.countDocuments({
      farmerId: req.params.id
    });

    const transactions = await Payment.countDocuments({
      farmerId: req.params.id
    });

    if (collections > 0 || transactions > 0) {
      return res.send("Cannot delete farmer with accounting records");
    }

    await Farmer.findByIdAndDelete(req.params.id);
    await Payment.deleteOne({ farmerId: req.params.id });

    res.redirect("/agent/farmers");
  } catch (error) {
    console.log(error);
    res.status(500).send("Delete Error");
  }
});

/* Fat Rate Method */

app.get("/agent/fat-rate", isAgentLoggedIn, async (req, res) => {
  try {
    const { FatRate } = req.models;
    const { milkType, fat, collectionDate } = req.query;

    console.log("Incoming Query:", req.query);

    const fatValue = parseFloat(fat);
    console.log("Parsed FAT:", fatValue);

    // Use selected collection date; fallback to today for older requests
    const selectedDate = collectionDate
  ? new Date(`${collectionDate}T23:59:59.999Z`)
  : new Date();

    if (Number.isNaN(selectedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection date."
      });
    }

    const fatRate = await FatRate.findOne({
      milkType,
      fromFat: { $lte: fatValue },
      toFat: { $gte: fatValue },
      effectiveFrom: { $lte: selectedDate }
    }).sort({ effectiveFrom: -1 });

    console.log("Matched Slab:", fatRate);

    res.json({ success: true, rate: fatRate?.rate || 0 });
  } catch (err) {
    console.log(err);
    res.json({ success: false, rate: 0 });
  }
});
/* ========================================================
   🥛 MILK COLLECTION MANAGEMENT ROUTES
   ======================================================== */

/* 1. 📥 Milk Collection Page */
app.get("/agent/collections", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection } = req.models;

    const farmers = await Farmer.find().sort({ name: 1 }).lean();
    const collections = await MilkCollection.find()
      .populate("farmerId")
      .sort({ createdAt: -1 })
      .lean();

    const formattedCollections = collections.map(doc => {
      const d = doc.createdAt ? new Date(doc.createdAt) : new Date();
      return {
        ...doc,
        farmerId: doc.farmerId || { farmerId: "N/A" },
        dateString: d.toLocaleDateString("en-IN") + " " + d.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit"
        })
      };
    });

    res.render("collections", { farmers, collections: formattedCollections });
  } catch (error) {
    console.log(error);
    res.status(500).send("Error loading milk collections page");
  }
});

/* 2. 📥 Save Milk Collection */
app.post("/agent/collections", isAgentLoggedIn, async (req, res) => {
  try {
    const { MilkCollection } = req.models;
    const {
      farmerId,
      session,
      milkType,
      liters,
      fat,
      snf,
      calcMethod,
      rate,
      fatPrice,
      snfPrice,
      totalAmount,
      manualEntry
    } = req.body;

    const parsedLiters = parseFloat(liters) || 0;
    const parsedFat = parseFloat(fat) || 0;
    const parsedSnf = calcMethod === 'fatBased' ? 0 : parseFloat(snf) || 0;
    const parsedRate = parseFloat(rate) || 0;
    const parsedFatPrice = parseFloat(fatPrice) || 0;
    const parsedSnfPrice = parseFloat(snfPrice) || 0;
    const parsedTotalAmount = parseFloat(totalAmount) || 0;
    const readingSource = manualEntry ? "Manual" : "Machine";

    let finalRate = parsedRate;
    let finalFatPrice = parsedFatPrice;
    let finalSnfPrice = parsedSnfPrice;

    // Keep database clean
    if (calcMethod === "dynamicTS") {
      finalFatPrice = 0;
      finalSnfPrice = 0;
    }

    if (calcMethod === "twoAxis") {
      finalRate = (parsedFat * finalFatPrice) + (parsedSnf * finalSnfPrice);
    }

    if (parsedLiters <= 0 || parsedFat <= 0 || (calcMethod !== "fatBased" && parsedSnf <= 0)) {
      return res.status(400).send("Liters, FAT and SNF readings are required.");
    }

    if (!farmerId || !session || !milkType) {
      return res.status(400).send("Farmer, Session and Milk Type are required.");
    }

    await MilkCollection.create({
      collectionAgent: req.session.agent,
      farmerId,
      session,
      milkType,
      readingSource,
      liters: parsedLiters,
      fat: parsedFat,
      snf: parsedSnf,
      calcMethod,
      rate: finalRate,
      fatPrice: finalFatPrice,
      snfPrice: finalSnfPrice,
      totalAmount: parsedTotalAmount
    });

    // ✅ FIXED: Pass req.models as second parameter for tenant-aware recalculation
    await recalculateFarmer(farmerId, req.models);

    if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
      return res.json({ success: true, message: "పాల సేకరణ విజయవంతంగా నమోదైనది!" });
    }

    return res.redirect("/agent/collections");
  } catch (error) {
    console.error("MongoDB Save Error Details:", error);
    res.status(500).send("Error saving milk entry to database");
  }
});
/* 3. ✏️ Edit Collection Form */
app.get("/agent/edit-collection/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection } = req.models;

    const collection = await MilkCollection.findById(req.params.id).lean();
    const farmers = await Farmer.find().sort({ name: 1 }).lean();
    const collectionsList = await MilkCollection.find().populate("farmerId").sort({ createdAt: -1 }).lean();

    const formattedCollections = collectionsList.map(doc => {
      const d = doc.createdAt ? new Date(doc.createdAt) : new Date();
      return {
        ...doc,
        farmerId: doc.farmerId || { farmerId: "N/A" },
        dateString: d.toLocaleDateString('en-IN')
      };
    });

    res.render("collections", { collection, farmers, collections: formattedCollections });
  } catch (error) {
    console.log(error);
    res.status(500).send("Error loading edit form");
  }
});

/* 4. 🔄 Update Collection */
app.post("/agent/update-collection/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { MilkCollection } = req.models;
    let {
      farmerId,
      session,
      milkType,
      liters,
      fat,
      snf,
      calcMethod,
      rate,
      fatPrice,
      snfPrice,
      totalAmount,
      manualEntry
    } = req.body;

    const parsedLiters = parseFloat(liters) || 0;
    const parsedFat = parseFloat(fat) || 0;
    const parsedSnf = calcMethod === 'fatBased' ? 0 : parseFloat(snf) || 0;
    let parsedRate = parseFloat(rate) || 0;
    let parsedFatPrice = parseFloat(fatPrice) || 0;
    let parsedSnfPrice = parseFloat(snfPrice) || 0;
    const parsedTotalAmount = parseFloat(totalAmount) || 0;
    const readingSource = manualEntry ? "Manual" : "Machine";

    // Keep database clean
    if (calcMethod === "dynamicTS") {
      parsedFatPrice = 0;
      parsedSnfPrice = 0;
    }

    if (calcMethod === "twoAxis") {
      parsedRate = 0;
    }

    if (parsedLiters <= 0 || parsedFat <= 0 || (calcMethod !== 'fatBased' && parsedSnf <= 0)) {
      return res.status(400).send("Required readings are missing.");
    }

    const oldCollection = await MilkCollection.findById(req.params.id);

    if (!oldCollection) {
      return res.status(404).send("Collection record not found");
    }

    await MilkCollection.findByIdAndUpdate(req.params.id, {
      collectionAgent: req.session.agent,
      farmerId,
      session,
      milkType,
      readingSource,
      liters: parsedLiters,
      fat: parsedFat,
      snf: parsedSnf,
      calcMethod,
      rate: parsedRate,
      fatPrice: parsedFatPrice,
      snfPrice: parsedSnfPrice,
      totalAmount: parsedTotalAmount
    });

    // ✅ FIXED: Pass req.models for tenant-aware recalculation
    await recalculateFarmer(oldCollection.farmerId, req.models);

    if (String(oldCollection.farmerId) !== String(farmerId)) {
      await recalculateFarmer(farmerId, req.models);
    }

    res.redirect("/agent/collections");
  } catch (error) {
    console.log(error);
    res.status(500).send("Error updating milk collection record");
  }
});
/* ========================================================
   BASE RATE ROUTES
   ======================================================== */

app.get("/agent/base-rate/:milkType", isAgentLoggedIn, async (req, res) => {
  try {
    const { BaseRate } = req.models;
    const { milkType } = req.params;

    const rates = await BaseRate.findOne({ milkType });

    if (!rates) {
      return res.json({ tsRate: 0, fatPrice: 0, snfPrice: 0 });
    }

    res.json(rates);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Server Error" });
  }
});

app.post("/agent/base-rate", isAgentLoggedIn, async (req, res) => {
  try {
    const { BaseRate } = req.models;
    const { milkType, tsRate, fatPrice, snfPrice } = req.body;

    const rates = await BaseRate.findOneAndUpdate(
      { milkType },
      { tsRate, fatPrice, snfPrice, updatedAt: new Date() },
      { returnDocument: "after", upsert: true }
    );

    res.json({ success: true, message: "Rates Updated Successfully", rates });
  } catch (err) {
    console.log(err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

app.post("/agent/base-rate/ts", isAgentLoggedIn, async (req, res) => {
  try {
    const { BaseRate } = req.models;
    const { milkType, tsRate } = req.body;

    const rates = await BaseRate.findOneAndUpdate(
      { milkType },
      { tsRate },
      { new: true, upsert: true }
    );

    res.json(rates);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post("/agent/base-rate/two-axis", isAgentLoggedIn, async (req, res) => {
  try {
    const { BaseRate } = req.models;
    const { milkType, fatPrice, snfPrice } = req.body;

    const rates = await BaseRate.findOneAndUpdate(
      { milkType },
      { fatPrice, snfPrice },
      { new: true, upsert: true }
    );

    res.json(rates);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

/* ========================================================
   FAT RATE CHART ROUTES
   ======================================================== */

// ============================================================
// FAT RATE CHART - CREATE / UPDATE
// ============================================================

app.post('/agent/fat-rate', isAgentLoggedIn, async (req, res) => {
    try {
        const { FatRate } = req.models;

        const {
            milkType,
            fromFat,
            toFat,
            rate,
            effectiveFrom,
            id
        } = req.body;

        const parsedFromFat = parseFloat(fromFat);
        const parsedToFat = parseFloat(toFat);
        const parsedRate = parseFloat(rate);

        // Validation
        if (
            !milkType ||
            !effectiveFrom ||
            !Number.isFinite(parsedFromFat) ||
            !Number.isFinite(parsedToFat) ||
            !Number.isFinite(parsedRate)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid FAT slab data."
            });
        }

        if (parsedFromFat < 0 || parsedToFat < 0 || parsedRate < 0) {
            return res.status(400).json({
                success: false,
                message: "FAT values and rate cannot be negative."
            });
        }

        if (parsedFromFat > parsedToFat) {
            return res.status(400).json({
                success: false,
                message: "FAT From cannot be greater than FAT To."
            });
        }

        const slabData = {
            milkType,
            fromFat: parsedFromFat,
            toFat: parsedToFat,
            rate: parsedRate,
            effectiveFrom: new Date(effectiveFrom)
        };

        // UPDATE
        if (id) {
            await FatRate.findByIdAndUpdate(
                id,
                slabData,
                {
                    new: true,
                    runValidators: true
                }
            );

            return res.json({
                success: true,
                message: "FAT slab updated successfully."
            });
        }

        // CREATE
        await FatRate.create(slabData);

        return res.json({
            success: true,
            message: "FAT slab saved successfully."
        });

    } catch (err) {
        console.error("FAT Rate Save Error:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to save FAT slab."
        });
    }
});

app.get('/agent/fat-rates/:milkType', isAgentLoggedIn, async (req, res) => {
  try {
    const { FatRate } = req.models;

    const slabs = await FatRate.find({
      milkType: req.params.milkType
    }).sort({ effectiveFrom: -1, fatFrom: 1 });

    res.json(slabs);
  } catch (error) {
    console.log(error);
    res.status(500).json({ success: false, message: "Failed to fetch fat rates" });
  }
});

app.delete('/agent/fat-rate/:id', isAgentLoggedIn, async (req, res) => {
  try {
    const { FatRate } = req.models;
    await FatRate.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    console.log(error);
    res.status(500).json({ success: false, message: "Failed to delete fat rate" });
  }
});

app.put('/agent/fat-rate/:id', isAgentLoggedIn, async (req, res) => {
    try {
        const { FatRate } = req.models;

        const {
            fromFat,
            toFat,
            rate,
            effectiveFrom
        } = req.body;

        const parsedFromFat = parseFloat(fromFat);
        const parsedToFat = parseFloat(toFat);
        const parsedRate = parseFloat(rate);

        if (
            !Number.isFinite(parsedFromFat) ||
            !Number.isFinite(parsedToFat) ||
            !Number.isFinite(parsedRate) ||
            !effectiveFrom
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid FAT slab data."
            });
        }

        if (parsedFromFat > parsedToFat) {
            return res.status(400).json({
                success: false,
                message: "FAT From cannot be greater than FAT To."
            });
        }

        await FatRate.findByIdAndUpdate(
            req.params.id,
            {
                fromFat: parsedFromFat,
                toFat: parsedToFat,
                rate: parsedRate,
                effectiveFrom: new Date(effectiveFrom)
            },
            {
                new: true,
                runValidators: true
            }
        );

        return res.json({
            success: true,
            message: "FAT rate updated successfully."
        });

    } catch (error) {
        console.error("FAT Rate Update Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update FAT rate"
        });
    }
});

app.get('/milkcollection/fat-rate', isAgentLoggedIn, async (req, res) => {
    try {
        const { FatRate } = req.models;

        // Read collectionDate along with milkType and fat
        const { milkType, fat, collectionDate } = req.query;

        const fatValue = parseFloat(fat);

        if (!milkType || !Number.isFinite(fatValue)) {
            return res.status(400).json({
                success: false,
                rate: 0,
                message: "Invalid milk type or FAT."
            });
        }

        // Use selected collection date; fallback to today
        const selectedDate = collectionDate
            ? new Date(`${collectionDate}T23:59:59.999Z`)
            : new Date();

        if (Number.isNaN(selectedDate.getTime())) {
            return res.status(400).json({
                success: false,
                rate: 0,
                message: "Invalid collection date."
            });
        }

        const fatRate = await FatRate.findOne({
            milkType,
            fromFat: { $lte: fatValue },
            toFat: { $gte: fatValue },
            effectiveFrom: { $lte: selectedDate }
        }).sort({
            effectiveFrom: -1
        });

        console.log("FAT RATE LOOKUP:", {
            milkType,
            fatValue,
            selectedDate,
            matched: fatRate
        });

        return res.json({
            success: true,
            rate: fatRate ? fatRate.rate : 0,
            fromFat: fatRate?.fromFat || 0,
            toFat: fatRate?.toFat || 0
        });

    } catch (error) {
        console.error("FAT Rate Lookup Error:", error);

        return res.status(500).json({
            success: false,
            rate: 0,
            message: "Failed to fetch FAT rate."
        });
    }
});
/* ========================================================
   FARMER LEDGER ROUTES
   ======================================================== */

app.get("/agent/farmer-ledger", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer } = req.models;

    const farmers = await Farmer.find().sort({ farmerId: 1 });

    res.render("farmerledger", {
      farmers,
      farmer: null,
      ledgerEntries: [],
      summary: {
        totalLiters: 0,
        grossAmount: 0,
        totalAdvance: 0,
        bonusAmount: 0,
        deductionAmount: 0,
        netPayable: 0,
        paidAmount: 0,
        netBalance: 0,
        morningMilk: 0,
        morningAmount: 0,
        eveningMilk: 0,
        eveningAmount: 0
      }
    });
  } catch (err) {
    console.log(err);
    res.send("Unable to load Farmer Ledger.");
  }
});

app.get("/agent/farmer-ledger/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection, Payment } = req.models;
const { CollectionAgent } = require("./mongodb");

const agent = await CollectionAgent.findById(req.session.agent).lean();
    const farmer = await Farmer.findById(req.params.id);

    if (!farmer) {
      return res.send("Farmer not found.");
    }

    const ledgerEntries = await MilkCollection.find({
      farmerId: farmer._id
    }).sort({ collectionDate: -1 });

    const payment = await Payment.findOne({ farmerId: farmer._id });

    let summary = {
      totalLiters: 0,
      grossAmount: 0,
      totalAdvance: 0,
      bonusAmount: 0,
      deductionAmount: 0,
      netPayable: 0,
      paidAmount: 0,
      netBalance: 0,
      morningMilk: 0,
      morningAmount: 0,
      eveningMilk: 0,
      eveningAmount: 0
    };


ledgerEntries.forEach(item => {
    const liters = Number(item.liters) || 0;
    const amount = Number(item.totalAmount) || 0;

    const session = String(item.session || "")
        .trim()
        .toLowerCase();

    // Overall totals
    summary.totalLiters += liters;
    summary.grossAmount += amount;

    // Morning session
    if (session === "morning") {
        summary.morningMilk += liters;
        summary.morningAmount += amount;
    }

    // Evening session
    else if (session === "evening") {
        summary.eveningMilk += liters;
        summary.eveningAmount += amount;
    }
});

// Debug: check calculated totals
console.log("Farmers Ledger Session Totals:", {
    totalRecords: ledgerEntries.length,
    totalLiters: summary.totalLiters,
    morningMilk: summary.morningMilk,
    eveningMilk: summary.eveningMilk,
    morningAmount: summary.morningAmount,
    eveningAmount: summary.eveningAmount
});

    if (payment) {
      summary.totalAdvance = payment.advanceAmount || 0;
      summary.paidAmount = payment.paidAmount || 0;
      summary.netBalance = payment.balanceDue || 0;
      summary.netPayable = payment.netPayableAmount || 0;
      summary.bonusAmount = payment.bonusAmount || 0;
      summary.deductionAmount = payment.deductionAmount || 0;
    }

    res.render("farmerledger", { agent, farmer, ledgerEntries, summary });
  } catch (err) {
    console.log(err);
    res.send("Unable to load ledger.");
  }
});

/* ========================================================
   PAYMENT ROUTES
   ======================================================== */

app.get("/agent/totals", isAgentLoggedIn, async (req, res) => {
  try {
    const { PaymentTransaction } = req.models;

    const transactions = await PaymentTransaction.find();

    let totalPaid = 0;
    let cashPayments = 0;
    let upiPayments = 0;
    let bankPayments = 0;
    let chequePayments = 0;

    transactions.forEach(t => {
      if (t.paymentStatus === "Paid" || t.paymentStatus === "Partial") {
        totalPaid += t.transactionAmount;

        if (t.paymentMethod === "Cash") cashPayments += t.transactionAmount;
        if (t.paymentMethod === "UPI") upiPayments += t.transactionAmount;
        if (t.paymentMethod === "Bank Transfer") bankPayments += t.transactionAmount;
        if (t.paymentMethod === "Cheque") chequePayments += t.transactionAmount;
      }
    });

    res.json({
      totalTransactions: transactions.length,
      totalPaid,
      cashPayments,
      upiPayments,
      bankPayments,
      chequePayments
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get("/agent/payments", isAgentLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection, Payment } = req.models;

    const collections = await MilkCollection.find()
      .populate("farmerId", "farmerId name");

    const farmerMap = {};

    collections.forEach(collection => {
      const key = collection.farmerId._id.toString();

      if (!farmerMap[key]) {
        farmerMap[key] = {
          farmerId: collection.farmerId,
          totalCollectionDays: 0,
          totalLiters: 0,
          totalMilkAmount: 0,
          dates: new Set()
        };
      }

      farmerMap[key].totalLiters += collection.liters;
      farmerMap[key].totalMilkAmount += collection.totalAmount;
      farmerMap[key].dates.add(collection.collectionDate.toISOString().split("T")[0]);
    });

    const paymentRows = [];

    for (const key in farmerMap) {
      const summary = farmerMap[key];
      summary.totalCollectionDays = summary.dates.size;
      delete summary.dates;

      const payment = await Payment.findOne({ farmerId: summary.farmerId._id });

      if (payment) {
        summary.advanceAmount = payment.advanceAmount || 0;
        summary.bonusAmount = payment.bonusAmount || 0;
        summary.deductionAmount = payment.deductionAmount || 0;
        summary.netPayableAmount = payment.netPayableAmount || summary.totalMilkAmount;
        summary.paidAmount = payment.paidAmount || 0;
        summary.balanceDue = payment.balanceDue || 0;
        summary.paymentStatus = payment.paymentStatus || "Pending";
        summary.lastPaymentMethod = payment.lastPaymentMethod || "";
        summary.lastPaymentDate = payment.lastPaymentDate || null;
        summary.pdfGenerated = payment.pdfGenerated || false;
        summary.whatsappSent = payment.whatsappSent || false;
        summary._id = payment._id;
      } else {
        summary.advanceAmount = 0;
        summary.bonusAmount = 0;
        summary.deductionAmount = 0;
        summary.netPayableAmount = summary.totalMilkAmount;
        summary.paidAmount = 0;
        summary.balanceDue = summary.totalMilkAmount;
        summary.paymentStatus = "Pending";
        summary.lastPaymentMethod = "";
        summary.lastPaymentDate = null;
        summary.pdfGenerated = false;
        summary.whatsappSent = false;
        summary._id = null;
      }

      paymentRows.push(summary);
    }

    res.render("payment", { payments: paymentRows });
  } catch (err) {
    console.log(err);
    res.status(500).send(err.message);
  }
});

app.post("/agent/api/pay/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { Payment, PaymentTransaction } = req.models;
    const {
      farmerId,
      totalCollectionDays,
      totalLiters,
      totalMilkAmount,
      advanceAmount,
      bonusAmount,
      deductionAmount,
      netPayableAmount,
      paidAmount,
      paymentType,
      paymentMethod,
      remarks
    } = req.body;

    const parsedTotalCollectionDays = parseInt(totalCollectionDays) || 0;
    const parsedTotalLiters = parseFloat(totalLiters) || 0;
    const parsedTotalMilkAmount = parseFloat(totalMilkAmount) || 0;
    const parsedAdvanceAmount = parseFloat(advanceAmount) || 0;
    const parsedBonusAmount = parseFloat(bonusAmount) || 0;
    const parsedDeductionAmount = parseFloat(deductionAmount) || 0;
    const parsedNetPayableAmount = parseFloat(netPayableAmount) || 0;
    const parsedPaidAmount = parseFloat(paidAmount) || 0;

    /* Validation */
    if (!farmerId) {
      return res.status(400).json({ success: false, message: "Farmer Id is missing." });
    }

    if (parsedNetPayableAmount <= 0) {
      return res.status(400).json({ success: false, message: "Invalid Net Payable Amount." });
    }

    if (parsedPaidAmount <= 0) {
      return res.status(400).json({ success: false, message: "Please enter a valid amount." });
    }

    if (!["Settlement", "Advance", "Bonus", "Deduction"].includes(paymentType)) {
      return res.status(400).json({ success: false, message: "Invalid payment type." });
    }

    /* Find Existing Summary */
    let payment = await Payment.findOne({ farmerId });

    /* Create First Summary */
    if (!payment) {
      payment = new Payment({
        farmerId,
        totalCollectionDays: parsedTotalCollectionDays,
        totalLiters: parsedTotalLiters,
        totalMilkAmount: parsedTotalMilkAmount,
        advanceAmount: parsedAdvanceAmount,
        bonusAmount: parsedBonusAmount,
        deductionAmount: parsedDeductionAmount,
        netPayableAmount: parsedNetPayableAmount,
        paidAmount: 0,
        balanceDue: parsedNetPayableAmount,
        paymentStatus: "Pending",
        lastPaymentMethod: "",
        lastPaymentDate: null,
        pdfGenerated: false,
        whatsappSent: false
      });
    }

    /* Update Summary */
    payment.totalCollectionDays = parsedTotalCollectionDays;
    payment.totalLiters = parsedTotalLiters;
    payment.totalMilkAmount = parsedTotalMilkAmount;
    payment.advanceAmount = parsedAdvanceAmount;
    payment.bonusAmount = parsedBonusAmount;
    payment.deductionAmount = parsedDeductionAmount;
    payment.netPayableAmount = parsedNetPayableAmount;

    if (paymentType === "Settlement") {
      const currentBalance = payment.balanceDue;
      if (parsedPaidAmount > currentBalance) {
        return res.status(400).json({ success: false, message: "Payment cannot exceed Balance Due." });
      }
      payment.paidAmount += parsedPaidAmount;
    } else if (paymentType === "Advance") {
      payment.advanceAmount += parsedPaidAmount;
    } else if (paymentType === "Bonus") {
      payment.bonusAmount += parsedPaidAmount;
    } else if (paymentType === "Deduction") {
      payment.deductionAmount += parsedPaidAmount;
    }

    /* Recalculate */
    payment.netPayableAmount = payment.totalMilkAmount + payment.bonusAmount - payment.advanceAmount - payment.deductionAmount;
    payment.balanceDue = payment.netPayableAmount - payment.paidAmount;
    payment.lastPaymentMethod = paymentMethod;
    payment.lastPaymentDate = new Date();
    payment.remarks = remarks || "";

    if (payment.balanceDue <= 0) {
      payment.paymentStatus = "Paid";
    } else if (payment.paidAmount > 0) {
      payment.paymentStatus = "Partial";
    } else {
      payment.paymentStatus = "Pending";
    }

    await payment.save();

    await PaymentTransaction.create({
      paymentId: payment._id,
      farmerId: payment.farmerId,
      transactionNumber: `TXN-${Date.now()}`,
      paymentType: paymentType || "Settlement",
      transactionAmount: parsedPaidAmount,
      paymentMethod: paymentMethod,
      paymentDate: payment.lastPaymentDate,
      remarks: remarks || "",
      transactionReference: "",
      paymentStatus: "Completed",
      pdfGenerated: false,
      pdfGeneratedAt: null,
      whatsappSent: false,
      whatsappSentAt: null
    });

    // ✅ FIXED: Pass req.models for tenant-aware recalculation
    await recalculateFarmer(farmerId, req.models);

    res.json({ success: true, paymentId: payment._id });
  } catch (err) {
    console.log(err);
    res.status(500).json({ success: false, message: err.message });
  }
});
app.get("/agent/api/payments/download-pdf/:farmerId", isAgentLoggedIn, async (req, res) => {
  res.send("PDF Generation Coming Soon");
});

app.post("/agent/api/payments/send-whatsapp", isAgentLoggedIn, async (req, res) => {
  res.json({ success: true });
});

/* ========================================================
   PAYMENT TRANSACTION ROUTES
   ======================================================== */

app.get("/agent/payment-transactions", isAgentLoggedIn, async (req, res) => {
  try {
    const { PaymentTransaction } = req.models;
    const { search = "", paymentType = "", paymentMethod = "", paymentStatus = "", fromDate = "", toDate = "" } = req.query;

    const filter = {};

    if (paymentType) filter.paymentType = paymentType;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (paymentStatus) filter.paymentStatus = paymentStatus;

    if (fromDate || toDate) {
      filter.paymentDate = {};
      if (fromDate) filter.paymentDate.$gte = new Date(fromDate);
      if (toDate) {
        const endDate = new Date(toDate);
        endDate.setHours(23, 59, 59, 999);
        filter.paymentDate.$lte = endDate;
      }
    }

    let transactions = await PaymentTransaction
      .find(filter)
      .populate("farmerId", "farmerId name")
      .sort({ paymentDate: -1 });

    if (search.trim()) {
  const searchText = search.trim().toLowerCase();

  transactions = transactions.filter(t => {
    const farmerCode =
      String(t.farmerId?.farmerId || "").toLowerCase();

    const farmerName =
      String(t.farmerId?.name || "").toLowerCase();

    return (
      farmerCode.includes(searchText) ||
      farmerName.includes(searchText)
    );
  });
}
    const totalPaid = transactions.reduce(
  (sum, t) => sum + Number(t.transactionAmount || 0), 0
);

const cashPayments = transactions
  .filter(t => t.paymentMethod === "Cash")
  .reduce((sum, t) => sum + Number(t.transactionAmount || 0), 0);

const upiPayments = transactions
  .filter(t => t.paymentMethod === "UPI")
  .reduce((sum, t) => sum + Number(t.transactionAmount || 0), 0);

const bankPayments = transactions
  .filter(t => t.paymentMethod === "Bank Transfer")
  .reduce((sum, t) => sum + Number(t.transactionAmount || 0), 0);

const chequePayments = transactions
  .filter(t => t.paymentMethod === "Cheque")
  .reduce((sum, t) => sum + Number(t.transactionAmount || 0), 0);
    res.render("paymenttransactions", {
      transactions,
      totalTransactions: transactions.length,
      totalPaid: totalPaid.toFixed(2),
      cashPayments: cashPayments.toFixed(2),
      upiPayments: upiPayments.toFixed(2),
      bankPayments: bankPayments.toFixed(2),
      chequePayments: chequePayments.toFixed(2),
      search,
      paymentType,
      paymentMethod,
      paymentStatus,
      fromDate,
      toDate
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Error loading transactions");
  }
});

app.get("/agent/payment-transactions/export", isAgentLoggedIn, async (req, res) => {
  try {
    const { PaymentTransaction } = req.models;
    const { search = "", paymentType = "", paymentMethod = "", paymentStatus = "", fromDate = "", toDate = "" } = req.query;

    const filter = {};

    if (paymentType) filter.paymentType = paymentType;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (paymentStatus) filter.paymentStatus = paymentStatus;

    if (fromDate || toDate) {
      filter.paymentDate = {};
      if (fromDate) filter.paymentDate.$gte = new Date(fromDate);
      if (toDate) {
        const endDate = new Date(toDate);
        endDate.setHours(23, 59, 59, 999);
        filter.paymentDate.$lte = endDate;
      }
    }

    let transactions = await PaymentTransaction
      .find(filter)
      .populate("farmerId", "farmerId name")
      .sort({ paymentDate: -1 });

    if (search) {
      const searchText = search.toLowerCase();
      transactions = transactions.filter(t => {
        const farmerCode = t.farmerId?.farmerId?.toLowerCase() || "";
        const farmerName = t.farmerId?.name?.toLowerCase() || "";
        return farmerCode.includes(searchText) || farmerName.includes(searchText);
      });
    }

    const totalPaid = transactions.reduce((sum, t) => sum + t.transactionAmount, 0);
    const cashPayments = transactions.filter(t => t.paymentMethod === "Cash").reduce((sum, t) => sum + t.transactionAmount, 0);
    const upiPayments = transactions.filter(t => t.paymentMethod === "UPI").reduce((sum, t) => sum + t.transactionAmount, 0);
    const bankPayments = transactions.filter(t => t.paymentMethod === "Bank Transfer").reduce((sum, t) => sum + t.transactionAmount, 0);
    const chequePayments = transactions.filter(t => t.paymentMethod === "Cheque").reduce((sum, t) => sum + t.transactionAmount, 0);

    res.render("paymenttransactions", {
      transactions,
      totalTransactions: transactions.length,
      totalPaid: totalPaid.toFixed(2),
      cashPayments: cashPayments.toFixed(2),
      upiPayments: upiPayments.toFixed(2),
      bankPayments: bankPayments.toFixed(2),
      chequePayments: chequePayments.toFixed(2),
      search,
      paymentType,
      paymentMethod,
      paymentStatus,
      fromDate,
      toDate
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Error loading transactions");
  }
});

app.get("/agent/payment-transactions/view/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { PaymentTransaction } = req.models;

    const transaction = await PaymentTransaction
      .findById(req.params.id)
      .populate("farmerId")
      .populate("paymentId");

    if (!transaction) return res.status(404).send("Transaction not found");

    res.render("view-payment-transaction", { transaction });
  } catch (err) {
    console.error(err);
    res.status(500).send("Error loading transaction");
  }
});

app.get("/agent/payment-transactions/delete/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { PaymentTransaction } = req.models;

    const transaction = await PaymentTransaction.findById(req.params.id);

    if (!transaction) {
      return res.status(404).send("Transaction not found");
    }

    const farmerId = transaction.farmerId;
    await PaymentTransaction.findByIdAndDelete(req.params.id);

    // ✅ FIXED: Pass req.models for tenant-aware recalculation
    await recalculateFarmer(farmerId, req.models);

    res.redirect("/agent/payment-transactions");
  } catch (err) {
    console.error(err);
    res.status(500).send("Delete failed");
  }
});


app.post("/agent/payment-transactions/update/:id", isAgentLoggedIn, async (req, res) => {
  try {
    const { PaymentTransaction } = req.models;
    const { transactionAmount, paymentMethod, remarks } = req.body;

    const transaction = await PaymentTransaction.findById(req.params.id);

    if (!transaction) {
      return res.status(404).send("Transaction not found");
    }

    const updatedAmount = Number(transactionAmount);

    if (!Number.isFinite(updatedAmount) || updatedAmount < 0) {
      return res.status(400).send("Invalid transaction amount");
    }

    await PaymentTransaction.findByIdAndUpdate(
      req.params.id,
      {
        transactionAmount: updatedAmount,
        paymentMethod,
        remarks
      },
      {
        new: true,
        runValidators: true
      }
    );

    await recalculateFarmer(transaction.farmerId, req.models);

    res.redirect("/agent/payment-transactions");

  } catch (err) {
    console.error("Payment Transaction Update Error:", err);
    res.status(500).send("Update failed");
  }
});
/* ========================================================
   FARMER PROTECTED ROUTES
   ======================================================== */

app.get("/farmerlogout", (req, res) => {
  req.session.farmer = null;
  req.session.destroy(() => {
    res.redirect("/farmerlogin");
  });
});

app.get("/farmerdashboardmenu", isFarmerLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection, PaymentTransaction } = req.models;
    const farmerId = req.session.farmer;

    const farmer = await Farmer.findById(farmerId).lean();

    if (!farmer) {
      return res.redirect("/farmerlogin");
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Today's collections
    const todayCollections = await MilkCollection.find({
      farmerId,
      createdAt: { $gte: today, $lt: tomorrow }
    }).sort({ createdAt: -1 }).lean();

    const todayMilk = todayCollections.reduce((sum, row) => sum + (row.liters || 0), 0);
    const todayAmount = todayCollections.reduce((sum, row) => sum + (row.totalAmount || 0), 0);

    // Month Collections
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthCollections = await MilkCollection.find({
      farmerId,
      createdAt: { $gte: startOfMonth }
    }).lean();

    const monthMilk = monthCollections.reduce((sum, row) => sum + (row.liters || 0), 0);
    const monthEarnings = monthCollections.reduce((sum, row) => sum + (row.totalAmount || 0), 0);

    const avgFat = monthCollections.length
      ? (monthCollections.reduce((s, r) => s + (r.fat || 0), 0) / monthCollections.length).toFixed(2)
      : "0.00";

    const avgSnf = monthCollections.length
      ? (monthCollections.reduce((s, r) => s + (r.snf || 0), 0) / monthCollections.length).toFixed(2)
      : "0.00";

    // Payments
    const payments = await PaymentTransaction.find({ farmerId })
      .sort({ paymentDate: -1 })
      .lean();

    const totalPaid = payments.reduce((sum, p) => sum + (p.transactionAmount || 0), 0);
    const pendingAmount = monthEarnings - totalPaid;
    const lastPayment = payments[0] || null;

    const lastCollections = await MilkCollection.find({ farmerId })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    res.render("farmerdashboardmenu", {
      farmer,
      todayMilk: todayMilk.toFixed(2),
      todayAmount: todayAmount.toFixed(2),
      monthMilk: monthMilk.toFixed(2),
      monthEarnings: monthEarnings.toFixed(2),
      avgFat,
      avgSnf,
      totalPaid: totalPaid.toFixed(2),
      pendingAmount: pendingAmount.toFixed(2),
      lastPayment,
      todayCollections,
      lastCollections,
      payments
    });
  } catch (err) {
    console.log(err);
    res.status(500).send("Dashboard Error");
  }
});

app.get("/farmer/collections", isFarmerLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection } = req.models;

    const farmer = await Farmer.findById(req.session.farmer);
    const collections = await MilkCollection.find({ farmerId: farmer._id })
      .sort({ createdAt: -1 })
      .lean();

    res.render("farmercollections", { farmer, collections });
  } catch (err) {
    console.log(err);
    res.send("Unable to load collections");
  }
});

app.get("/farmer/payments", isFarmerLoggedIn, async (req, res) => {
  try {
    const { Farmer, PaymentTransaction } = req.models;

    const farmer = await Farmer.findById(req.session.farmer);
    const payments = await PaymentTransaction.find({ farmerId: farmer._id })
      .sort({ paymentDate: -1 })
      .lean();

    res.render("farmerpayments", { farmer, payments });
  } catch (err) {
    console.log(err);
    res.send("Unable to load payments");
  }
});

app.get("/farmer/statement", isFarmerLoggedIn, async (req, res) => {
  try {
    const { Farmer, MilkCollection, PaymentTransaction } = req.models;

    const farmer = await Farmer.findById(req.session.farmer);
    const collections = await MilkCollection.find({ farmerId: farmer._id })
      .sort({ createdAt: -1 })
      .lean();

    const payments = await PaymentTransaction.find({ farmerId: farmer._id }).lean();

    res.render("farmerstatement", { farmer, collections, payments });
  } catch (err) {
    console.log(err);
    res.send("Unable to load statement");
  }
});

app.get("/farmer/changepassword", isFarmerLoggedIn, (req, res) => {
  res.render("farmerchangepassword");
});

app.post("/farmer/changepassword", isFarmerLoggedIn, async (req, res) => {
  try {
    const { Farmer } = req.models;
    const { oldPassword, newPassword } = req.body;

    const farmer = await Farmer.findById(req.session.farmer);
    const match = await bcrypt.compare(oldPassword, farmer.password);

    if (!match) {
      return res.send("Old Password Incorrect");
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await Farmer.findByIdAndUpdate(farmer._id, { password: hashed });

    res.redirect("/farmerdashboardmenu");
  } catch (err) {
    console.log(err);
    res.send("Password Update Failed");
  }
});
// ==========================================================
// SUPER ADMIN → CREATE DAIRY TENANT + COLLECTION AGENT
// Ksheera SaaS Production Route super admin total routes start here
// ==========================================================

// ==========================================================
// SUPER ADMIN DASHBOARD
// ==========================================================

// ==========================================================
// SUPER ADMIN DASHBOARD
// Ksheera SaaS - Tenant = Collection Agent
// ==========================================================

// ==========================================================
// SUPER ADMIN DASHBOARD
// Ksheera SaaS Production Dashboard
// ==========================================================

app.get("/admin/dashboard", async (req, res) => {

    try {

        // Super Admin Session Check
        if (!req.session.admin) {
            return res.redirect("/superadminlogin");
        }

        // ======================================================
        // GET ALL DAIRY TENANTS (Collection Agents)
        // ======================================================

        const tenants = await CollectionAgent
            .find()
            .sort({ createdAt: -1 })
            .lean();

        // ======================================================
        // RECENTLY CREATED TENANTS
        // ======================================================

        const latestTenants = tenants.slice(0, 5);

        // ======================================================
        // DASHBOARD SUMMARY
        // (Phase 2 values will come from tenant databases)
        // ======================================================

        const dashboard = {

            totalTenants: await CollectionAgent.countDocuments({
                status: "Active"
            }),

            totalFarmers: 0,

            todayMilk: 0,

            todayRevenue: 0

        };

        // ======================================================
        // RENDER DASHBOARD
        // ======================================================

        res.render("admindashboard", {

            admin: req.session.admin,

            dashboard,

            tenants,

            latestTenants

        });

    } catch (error) {

        console.log("Dashboard Error:", error);

        res.status(500).send("Dashboard Error");

    }

});
//tenant creation route for super admin//
// ==========================================================
// SUPER ADMIN → CREATE DAIRY TENANT + COLLECTION AGENT
// Ksheera SaaS Production Route
// ==========================================================
app.post("/admin/tenant/create", isSuperAdminLoggedIn, async (req, res) => {
    try {
    const bcrypt = require("bcrypt");

    // ===========================================
    // MASTER DATABASE MODELS
    // ===========================================
    const {
      CollectionAgent,
      Counter,
      getTenantConnection,
    } = require("./mongodb");

    const {
      // Dairy (Tenant) Details
      tenantName,
      ownerName,
      ownerEmail,
      ownerMobile,
      district,
      mandal,
      village,
      plan,

      // Collection Agent Details
      agentName,
      username,
      agentEmail,
      agentMobile,
      password,
      centerName,

      // Account Settings
      status,
      subscriptionStatus,
    } = req.body;

    // ======================================================
    // 1. VALIDATE REQUIRED FIELDS
    // ======================================================

    const requiredFields = {
      tenantName,
      ownerName,
      ownerEmail,
      ownerMobile,
      district,
      mandal,
      village,
      plan,
      agentName,
      username,
      agentEmail,
      agentMobile,
      password,
      centerName,
    };

    for (const [field, value] of Object.entries(requiredFields)) {
      if (typeof value !== "string" || !value.trim()) {
        return res.status(400).send(`${field} is required.`);
      }
    }

    // ======================================================
    // 2. NORMALIZE UNIQUE AGENT FIELDS
    // ======================================================

    const normalizedUsername = username.trim().toLowerCase();
    const normalizedEmail = agentEmail.trim().toLowerCase();
    const normalizedMobile = agentMobile.trim();

    // ======================================================
    // 3. CHECK DUPLICATE COLLECTION AGENT USERNAME
    // ======================================================

    const usernameExists = await CollectionAgent.findOne({
      username: normalizedUsername,
    });

    if (usernameExists) {
      return res.status(400).send(
        "Collection Agent username already exists."
      );
    }

    // ======================================================
    // 4. CHECK DUPLICATE COLLECTION AGENT EMAIL
    // ======================================================

    const emailExists = await CollectionAgent.findOne({
      email: normalizedEmail,
    });

    if (emailExists) {
      return res.status(400).send(
        "Collection Agent email already exists."
      );
    }

    // ======================================================
    // 5. CHECK DUPLICATE COLLECTION AGENT MOBILE
    // ======================================================

    const mobileExists = await CollectionAgent.findOne({
      mobile: normalizedMobile,
    });

    if (mobileExists) {
      return res.status(400).send(
        "Collection Agent mobile number already exists."
      );
    }

    // ======================================================
    // 6. GENERATE TENANT ID (TEN001, TEN002...)
    // ======================================================

    const tenantCounter = await Counter.findByIdAndUpdate(
      "tenantId",
      { $inc: { seq: 1 } },
      {
        returnDocument: "after",
        upsert: true,
      }
    );

    const tenantId = `TEN${String(tenantCounter.seq).padStart(3, "0")}`;

    // ======================================================
    // 7. GENERATE TENANT DATABASE NAME
    // ======================================================

    const databaseName = `ksheera_${tenantId.toLowerCase()}`;

    // ======================================================
    // 8. CREATE TENANT DATABASE CONNECTION
    // ======================================================

    const tenantConnection = await getTenantConnection(databaseName);

const db = tenantConnection.connection.db;

if (!db) {
    throw new Error("Tenant database connection is not initialized.");
}
    // ======================================================
    // 9. INITIALIZE TENANT DATABASE COLLECTIONS
    // ======================================================

    const collections = [
      "farmers",
      "milkcollections",
      "farmerledgers",
      "payments",
      "paymenttransactions",
      "baserates",
      "fatrates",
      "counters",
    ];

    for (const collectionName of collections) {
      const exists = await db
        .listCollections({ name: collectionName })
        .toArray();

      if (exists.length === 0) {
        await db.createCollection(collectionName);
        console.log(`Created collection: ${collectionName}`);
      } else {
        console.log(`Collection already exists: ${collectionName}`);
      }
    }

    // ======================================================
    // 10. HASH COLLECTION AGENT PASSWORD
    // ======================================================

    const hashedPassword = await bcrypt.hash(password, 10);

    // ======================================================
    // 11. CREATE COLLECTION AGENT IN MASTER DATABASE
    // ======================================================

    const newAgent = new CollectionAgent({

      // ---------------- SaaS Tenant Details ----------------
      tenantId,
      tenantName: tenantName.trim(),
      databaseName,

      ownerName: ownerName.trim(),
      ownerEmail: ownerEmail.trim().toLowerCase(),
      ownerMobile: ownerMobile.trim(),

      district: district.trim(),
      mandal: mandal.trim(),
      village: village.trim(),

      plan: plan.trim(),

      // ---------------- Collection Agent Details ----------------
      name: agentName.trim(),
      username: normalizedUsername,
      password: hashedPassword,
      mobile: normalizedMobile,
      email: normalizedEmail,
      centerName: centerName.trim(),

      // ---------------- SaaS Account Settings ----------------
      status,
      subscriptionStatus,
      role: "COLLECTION_AGENT",
    });

    await newAgent.save();

    // ======================================================
    // 12. LOG SUCCESS
    // ======================================================

    console.log("======================================");
    console.log("New Dairy Tenant Created Successfully");
    console.log("Tenant Name        :", tenantName);
    console.log("Tenant ID          :", tenantId);
    console.log("Database           :", databaseName);
    console.log("Owner              :", ownerName);
    console.log("Plan               :", plan);
    console.log("Subscription Status:", subscriptionStatus);
    console.log("Agent Name         :", agentName);
    console.log("Username           :", normalizedUsername);
    console.log("======================================");

    // ======================================================
    // 13. REDIRECT TO SUPER ADMIN DASHBOARD
    // ======================================================

    return res.redirect("/super-admin/dashboard?view=tenants");
  
  } catch (error) {

    console.error("Tenant Creation Error:", error);

    if (error.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern || {})[0];

      const messages = {
        username: "Collection Agent username already exists.",
        email: "Collection Agent email already exists.",
        mobile: "Collection Agent mobile number already exists.",
        tenantId: "Generated Tenant ID already exists.",
        databaseName: "Generated database name already exists.",
        agentId: "Generated Agent ID already exists."
      };

      return res.status(400).send(
        messages[duplicateField] ||
        "A record with one of these unique details already exists."
      );
    }

    return res.status(500).send(
      "Unable to create Dairy Tenant: " + error.message
    );

  }
});
app.post("/admin/tenant/delete/:id", isSuperAdminLoggedIn, async (req, res) => {
    try {
        const agent = await CollectionAgent.findById(req.params.id);

        if (!agent) {
            return res.status(404).send("Dairy Tenant not found.");
        }

        const databaseName = agent.databaseName;

        if (!databaseName) {
            return res.status(400).send("Tenant database name is missing.");
        }

        // Drop tenant database first
        const tenant = await getTenantConnection(databaseName);

        await tenant.connection.dropDatabase();

        console.log(`Tenant Database Deleted: ${databaseName}`);

        // Remove master record only after successful DB deletion
        await CollectionAgent.findByIdAndDelete(req.params.id);

        console.log("Dairy Tenant Deleted Successfully");

        return res.redirect("/admin/dashboard");

    } catch (error) {
        console.error("Delete Tenant Error:", error);
        return res.status(500).send("Tenant deletion failed.");
    }
});
// ==========================================================
// VIEW TENANT DETAILS from database on dashboard
// ==========================================================

app.get("/admin/tenants", isSuperAdminLoggedIn, async (req, res) => {
      try {
        const tenants = await CollectionAgent.find({})
            .sort({ createdAt: -1 });

        res.render("admintenantlist", {
            admin: req.session.superAdmin,
            tenants
        });

    } catch (error) {
        console.error("Dairy Tenant List Error:", error);
        res.status(500).send("Unable to load Dairy Tenants");
    }
});
// ==========================================================
// VIEW TENANT DETAILS
// ==========================================================

app.get("/admin/tenant/:id", isSuperAdminLoggedIn, async (req, res) => {
    try {

        const tenant = await Tenant.findById(req.params.id).lean();

        if (!tenant) {
            return res.send("Tenant not found.");
        }

        const agent = await CollectionAgent.findOne({
            tenantId: tenant.tenantId
        }).lean();

        res.render("tenantview", {
            tenant,
            agent
        });

    } catch (error) {

        console.log(error);

        res.status(500).send("View Tenant Error");

    }

});
// ==========================================================
// EDIT TENANT PAGE
// ==========================================================

// ==========================================================
// EDIT TENANT + COLLECTION AGENT
// ==========================================================

app.get("/admin/tenant/edit/:id", isSuperAdminLoggedIn, async (req, res) => {

    try {

        const tenant = await Tenant.findById(req.params.id).lean();

        if (!tenant) {
            return res.send("Tenant not found.");
        }

        const agent = await CollectionAgent.findOne({
            tenantId: tenant.tenantId
        }).lean();

        res.render("edittenant", {
            tenant,
            agent
        });

    } catch (error) {

        console.log(error);

        res.status(500).send("Edit Tenant Error");

    }

});
// ==========================================================
// UPDATE TENANT + COLLECTION AGENT
// ==========================================================

app.post("/admin/tenant/update/:id", isSuperAdminLoggedIn, async (req, res) => {

    try {

        const {

            tenantName,
            ownerName,
            email,
            mobile,

            district,
            mandal,
            village,
            plan,

            agentName,
            username,
            agentEmail,
            agentMobile,
            centerName

        } = req.body;

        const tenant = await Tenant.findById(req.params.id);

        if (!tenant) {
            return res.send("Tenant not found.");
        }

        tenant.tenantName = tenantName;
        tenant.ownerName = ownerName;
        tenant.email = email.toLowerCase();
        tenant.mobile = mobile;

        tenant.address.district = district;
        tenant.address.mandal = mandal;
        tenant.address.village = village;

        tenant.subscription.plan = plan;

        await tenant.save();

        await CollectionAgent.findOneAndUpdate(
            { tenantId: tenant.tenantId },
            {
                name: agentName,
                username: username.toLowerCase(),
                email: agentEmail.toLowerCase(),
                mobile: agentMobile,
                centerName,
                village
            }
        );

        res.redirect("/super-admin/dashboard?view=tenants");

    } catch (error) {

        console.log(error);

        res.status(500).send("Update Error");

    }

});
// ==========================================================
// CHANGE COLLECTION AGENT STATUS
// ==========================================================

app.get("/admin/collectionagent/status/:id", isSuperAdminLoggedIn, async (req, res) => {

    try {

        const agent = await CollectionAgent.findById(req.params.id);

        if (!agent) {
            return res.send("Collection Agent not found.");
        }

        if (agent.status === "Active") {
            agent.status = "Inactive";
        }

        else if (agent.status === "Inactive") {
            agent.status = "Blocked";
        }

        else {
            agent.status = "Active";
        }

        await agent.save();

        res.redirect("/super-admin/dashboard?view=tenants");

    } catch (error) {

        console.log(error);

        res.status(500).send("Status Update Error");

    }

});
// ==========================================================
// RESET COLLECTION AGENT PASSWORD
// ==========================================================

app.post("/admin/collectionagent/reset/:id", isSuperAdminLoggedIn, async (req, res) => {

    try {

        const bcrypt = require("bcrypt");

        const { password } = req.body;

        const agent = await CollectionAgent.findById(req.params.id);

        if (!agent) {
            return res.send("Collection Agent not found.");
        }

        const hashedPassword =
            await bcrypt.hash(password, 10);

        agent.password = hashedPassword;

        agent.passwordChangedAt = new Date();

        await agent.save();

        res.redirect("/super-admin/dashboard?view=tenants");

    } catch (error) {

        console.log(error);

        res.status(500).send("Password Reset Error");

    }

});
//collection fatrate method based on chart routes begin here//
// ============================================================
// CREATE FAT CHART (FAT BASED METHOD)
// Creates FAT slabs like 3.01-3.10, 3.11-3.20, ...
// SaaS: Saves into logged-in tenant database.
// ============================================================

// ============================================================
// CREATE FAT CHART (Tenant Wise)
// ============================================================

// ============================================================
// CREATE MANUAL FAT SLAB (Tenant Wise)
// ============================================================

app.post("/rates/fat-chart/create", async (req, res) => {

    try {

        const FatRate = req.models.FatRate;

        const {
            milkType,
            fromFat,
            toFat,
            rate,
            effectiveFrom
        } = req.body;

        // ======================================================
        // VALIDATION
        // ======================================================

        if (
            !milkType ||
            fromFat === undefined ||
            toFat === undefined ||
            rate === undefined ||
            !effectiveFrom
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        // ======================================================
        // CHECK DUPLICATE FAT SLAB
        // ======================================================

        const existingSlab = await FatRate.findOne({
            milkType,
            effectiveFrom: new Date(effectiveFrom),
            fromFat: Number(fromFat),
            toFat: Number(toFat)
        });

        if (existingSlab) {
            return res.status(400).json({
                success: false,
                message: "This FAT slab already exists for the selected date."
            });
        }

        // ======================================================
        // CHECK OVERLAPPING FAT RANGE
        // ======================================================

        const overlap = await FatRate.findOne({
            milkType,
            effectiveFrom: new Date(effectiveFrom),
            fromFat: { $lte: Number(toFat) },
            toFat: { $gte: Number(fromFat) }
        });

        if (overlap) {
            return res.status(400).json({
                success: false,
                message: "FAT range overlaps with an existing slab."
            });
        }

        // ======================================================
        // SAVE ONE FAT SLAB
        // ======================================================

        const newSlab = await FatRate.create({
            milkType,
            fromFat: Number(fromFat),
            toFat: Number(toFat),
            rate: Number(rate),
            effectiveFrom: new Date(effectiveFrom)
        });

        // ======================================================
        // LOG SUCCESS
        // ======================================================

        console.log("======================================");
        console.log("FAT Slab Created Successfully");
        console.log("Tenant DB  :", req.session.databaseName);
        console.log("Milk Type  :", milkType);
        console.log("FAT Range  :", `${fromFat} - ${toFat}`);
        console.log("Rate       :", rate);
        console.log("Effective  :", effectiveFrom);
        console.log("======================================");

        return res.status(201).json({
            success: true,
            message: "FAT Slab created successfully.",
            slab: newSlab
        });

    } catch (error) {

        console.error("Fat Slab Creation Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create FAT Slab."
        });

    }

});
// ============================================================
// GET FAT CHART PAGE (Tenant Wise)
// ============================================================

// ============================================================
// GET FAT CHART PAGE (Tenant Wise)
// ============================================================

app.get("/rates/fat-chart", async (req, res) => {

    try {

        const FatRate = req.models.FatRate;

        // Group charts by Milk Type + Effective Date
        const charts = await FatRate.aggregate([

            {
                $sort: {
                    milkType: 1,
                    effectiveFrom: -1,
                    fromFat: 1
                }
            },

            {
                $group: {
                    _id: {
                        milkType: "$milkType",
                        effectiveFrom: "$effectiveFrom"
                    },

                    slabs: {
                        $push: "$$ROOT"
                    },

                    totalSlabs: {
                        $sum: 1
                    }
                }
            },

            {
                $sort: {
                    "_id.effectiveFrom": -1,
                    "_id.milkType": 1
                }
            }

        ]);

        res.render("fat-chart-management", {
            title: "Fat Chart Management",
            charts,
            databaseName: req.session.databaseName,
            tenantName: req.session.tenantName
        });

    } catch (error) {

        console.error("Error Loading FAT Chart:", error);

        res.status(500).send("Unable to load FAT Chart.");

    }

});
// ============================================================
// UPDATE SINGLE FAT SLAB RATE
// ============================================================

app.post("/rates/fat-chart/update", async (req, res) => {

    try {

        const FatRate = req.models.FatRate;

        const {
            slabId,
            rate
        } = req.body;

        await FatRate.findByIdAndUpdate(
            slabId,
            {
                rate: Number(rate)
            },
            {
                runValidators: true
            }
        );

        console.log("FAT Slab Updated:", slabId);

        res.redirect("/rates/fat-chart");

    } catch (error) {

        console.error("Update FAT Slab Error:", error);

        res.status(500).send("Unable to update FAT Slab.");

    }

});
// ============================================================
// DELETE COMPLETE FAT CHART
// ============================================================

app.post("/rates/fat-chart/delete", async (req, res) => {

    try {

        const FatRate = req.models.FatRate;
        const { slabId } = req.body;

        if (!slabId) {
            return res.status(400).json({
                success: false,
                message: "Slab ID is required."
            });
        }

        await FatRate.findByIdAndDelete(slabId);

        return res.json({
            success: true,
            message: "FAT Slab deleted successfully."
        });

    } catch (error) {

        console.error("Delete FAT Slab Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to delete FAT Slab."
        });

    }

});
// ============================================================
// GET FAT SLABS (JSON - Tenant Wise)
// ============================================================

app.get("/rates/fat-chart/list", async (req, res) => {

    try {

        const FatRate = req.models.FatRate;
        const { milkType } = req.query;

        const query = {};

        if (milkType) {
            query.milkType = milkType;
        }

        const slabs = await FatRate.find(query)
            .sort({
                effectiveFrom: -1,
                fromFat: 1
            })
            .lean();

        return res.json(slabs);

    } catch (error) {

        console.error("Load FAT Slabs Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load FAT Slabs."
        });

    }

});
// ============================================================
// GET FAT RATE FOR COLLECTION ENTRY
// ============================================================

app.post("/collection/get-fat-rate", async (req, res) => {

    try {

        const FatRate = req.models.FatRate;

        const {
            milkType,
            fat
        } = req.body;

        const slab = await FatRate.findOne({
    milkType,
    fromFat: {
        $lte: Number(fat)
    },
    toFat: {
        $gte: Number(fat)
    },
    effectiveFrom: {
        $lte: new Date()
    }
}).sort({
    effectiveFrom: -1
});

        if (!slab) {
            return res.json({
                success: false,
                message: "No FAT slab found."
            });
        }

        res.json({
            success: true,
            rate: slab.rate,
            fromFat: slab.fromFat,
            toFat: slab.toFat
        });

    } catch (error) {

        console.error(error);

        res.json({
            success: false,
            message: "Server Error."
        });

    }

});

// ==========================================================
// SUPER ADMIN RESET COLLECTION AGENT PASSWORD
// ==========================================================

app.get("/admin/collectionagent/reset/:id", async (req, res) => {

    try {

        if (!req.session.admin) {
            return res.redirect("/superadminlogin");
        }

        const agent = await CollectionAgent.findById(req.params.id);

        if (!agent) {
            return res.send("Collection Agent not found.");
        }

        const defaultPassword = await bcrypt.hash("Ksheera@123", 10);

        agent.password = defaultPassword;
        agent.passwordChangedAt = new Date();

        await agent.save();

        console.log("Password Reset:", agent.username);

        res.redirect("/admin/dashboard");

    } catch (error) {

        console.log(error);
        res.status(500).send("Password Reset Error");

    }

});
// ==========================================================
// SUPER ADMIN CHANGE COLLECTION AGENT STATUS
// ==========================================================

app.get("/admin/collectionagent/status/:id", async (req, res) => {

    try {

        if (!req.session.admin) {
            return res.redirect("/superadminlogin");
        }

        const agent = await CollectionAgent.findById(req.params.id);

        if (!agent) {
            return res.send("Collection Agent not found.");
        }

        agent.status =
            agent.status === "Active"
                ? "Inactive"
                : "Active";

        await agent.save();

        console.log("Status Updated:", agent.username, agent.status);

        res.redirect("/admin/dashboard");

    } catch (error) {

        console.log(error);
        res.status(500).send("Status Update Error");

    }

});
/*admin-superadmin routes*/
app.post("/adminforgotpassword", async (req, res) => {
    let admin = null;

    try {
        const email = req.body.email?.trim().toLowerCase();

        if (!email) {
            return res.status(400).send("Please enter your admin email.");
        }

        const apiKey = process.env.RESEND_API_KEY;
        const fromEmail = process.env.RESEND_FROM_EMAIL;
        const appUrl = process.env.APP_BASE_URL;

        if (!apiKey || !fromEmail || !appUrl) {
            console.error("Admin password reset email configuration missing.");
            return res.status(500).send("Email service is not configured.");
        }

        // Connect to the existing Admin account database
        const masterDB = mongoose.connection.useDb("superadmin", {
            useCache: true
        });

        const SuperAdmin =
            masterDB.models.SuperAdmin ||
            masterDB.model("SuperAdmin", schemas.superAdminSchema);

        admin = await SuperAdmin.findOne({
            email,
            status: "Active"
        });

        const genericMessage =
            "If an admin account exists for that email, a password reset link has been sent. Please check your inbox and spam folder.";

        // Do not reveal whether the email exists
        if (!admin) {
            return res.status(200).send(genericMessage);
        }

        // Generate secure token
        const rawToken = crypto.randomBytes(32).toString("hex");

        const hashedToken = crypto
            .createHash("sha256")
            .update(rawToken)
            .digest("hex");

        admin.resetPasswordToken = hashedToken;
        admin.resetPasswordExpires =
            new Date(Date.now() + 15 * 60 * 1000);

        await admin.save();

        const resetLink =
            `${appUrl.replace(/\/$/, "")}/adminresetpassword?token=${rawToken}`;

        const resend = new Resend(apiKey);

        const { error } = await resend.emails.send({
            from: fromEmail,
            to: admin.email,
            subject: "Ksheera - Admin Password Reset",
            html: `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;">
                    <h2>Ksheera Admin Password Reset</h2>

                    <p>Hello,</p>

                    <p>
                        We received a request to reset your Admin account password.
                    </p>

                    <p>
                        <a href="${resetLink}"
                           style="display:inline-block;padding:12px 22px;
                           background:#1769aa;color:#ffffff;
                           text-decoration:none;border-radius:5px;">
                            Reset Password
                        </a>
                    </p>

                    <p>This link expires in 15 minutes.</p>

                    <p>If you did not request this, please ignore this email.</p>

                    <p>Regards,<br>Ksheera Team</p>
                </div>
            `
        });

        if (error) {
            admin.resetPasswordToken = null;
            admin.resetPasswordExpires = null;
            await admin.save();

            console.error("Admin Resend Error:", error);

            return res.status(500).send(
                "Unable to send reset email. Please try again."
            );
        }

        return res.status(200).send(genericMessage);

    } catch (error) {
        // Remove token if an error happened after it was stored
        if (admin) {
            try {
                admin.resetPasswordToken = null;
                admin.resetPasswordExpires = null;
                await admin.save();
            } catch (cleanupError) {
                console.error("Admin token cleanup error:", cleanupError);
            }
        }

        console.error("Admin Forgot Password Error:", error);
        return res.status(500).send("Server Error");
    }
});
app.get("/adminforgotpassword", (req, res) => {
    res.render("adminforgotpassword");
});
app.get("/adminresetpassword", async (req, res) => {
    try {
        const token = String(req.query.token || "");

        if (!token) {
            return res.status(400).send(
                "Invalid or expired password reset link. Please request a new one."
            );
        }

        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        const masterDB = mongoose.connection.useDb("superadmin", {
            useCache: true
        });

        const SuperAdmin =
            masterDB.models.SuperAdmin ||
            masterDB.model("SuperAdmin", schemas.superAdminSchema);

        const admin = await SuperAdmin.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: new Date() },
    status: "Active"
}).select("+resetPasswordToken +resetPasswordExpires");
        if (!admin) {
            return res.status(400).send(
                "Invalid or expired password reset link. Please request a new one."
            );
        }

        return res.render("adminresetpassword", { token });

    } catch (error) {
        console.error("Admin Reset Page Error:", error);
        return res.status(500).send("Server Error");
    }
});
app.post("/adminresetpassword", async (req, res) => {
    try {
        const { token, password, confirm_password } = req.body;

        if (!token || !password || !confirm_password) {
            return res.status(400).send("All fields are required.");
        }

        if (password !== confirm_password) {
            return res.status(400).send("Passwords do not match.");
        }

        // Same password rules as your reset page
        const passwordValid =
            password.length >= 8 &&
            /[A-Z]/.test(password) &&
            /[a-z]/.test(password) &&
            /[0-9]/.test(password) &&
            /[^A-Za-z0-9]/.test(password);

        if (!passwordValid) {
            return res.status(400).send(
                "Password must contain at least 8 characters, uppercase, lowercase, number and special character."
            );
        }

        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        const masterDB = mongoose.connection.useDb("superadmin", {
            useCache: true
        });

        const SuperAdmin =
            masterDB.models.SuperAdmin ||
            masterDB.model("SuperAdmin", schemas.superAdminSchema);

        const hashedPassword = await bcrypt.hash(password, 10);

        // Atomic update: the token can only be used once
        const result = await SuperAdmin.updateOne(
            {
                resetPasswordToken: hashedToken,
                resetPasswordExpires: { $gt: new Date() },
                status: "Active"
            },
            {
                $set: {
                    password: hashedPassword,
                    resetPasswordToken: null,
                    resetPasswordExpires: null
                }
            }
        );

        if (result.modifiedCount !== 1) {
            return res.status(400).send(
                "Invalid or expired password reset link. Please request a new one."
            );
        }

        return res.status(200).send("Password reset successfully.");

    } catch (error) {
        console.error("Admin Reset Password Error:", error);
        return res.status(500).send("Server Error");
    }
});
/*tenant edit and delete routes*/
 // ==========================================================
// COLLECTION AGENT LOGOUT
// ==========================================================

app.get("/collectionagentlogout", (req, res) => {

    req.session.destroy(() => {
        res.redirect("/collectionagentlogin");
    });

});

/* ========================================================
   WEB SOCKET SERVER
   ======================================================== */
io.on("connection", (socket) => {
  console.log("Client Connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("Client Disconnected:", socket.id);
  });
});

/* ========================================================
   SERVER INITIALIZATION
   ======================================================== */

const PORT = process.env.PORT || 3000;

connectDB
    .then(() => {
        console.log("MongoDB Master Connected");

        if (!server.listening) {
            server.listen(PORT, () => {
                console.log(`Server running on port ${PORT}`);
            });
        }
    })
    .catch((error) => {
        console.error("MongoDB Connection Failed:", error);
        process.exit(1);
    });