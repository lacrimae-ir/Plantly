const { app, BrowserWindow, ipcMain, Menu } = require("electron");
const path = require("path");
const { startStaticServer } = require("./staticServer");

const isDev = process.env.NODE_ENV === "development";
const DEV_FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";
const DEV_BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:4000";

let mainWindow = null;
let backendServer = null;
let staticServer = null;
let closeMcpFn = null;
let activeBackendUrl = DEV_BACKEND_URL;

function startEmbeddedBackend() {
  return new Promise((resolve, reject) => {
    try {
      if (app.isPackaged) {
        process.env.PLANTCARE_DB_PATH = path.join(
          app.getPath("userData"),
          "plantcare.sqlite"
        );
        process.env.HF_CACHE_DIR = path.join(
          app.getPath("userData"),
          "hf-cache"
        );
      }

      const backendEntry = path.join(__dirname, "..", "backend", "dist", "index.js");
      const mcpClientEntry = path.join(__dirname, "..", "backend", "dist", "mcp", "client.js");
      const { createApp } = require(backendEntry);
      const { closeMcpClient } = require(mcpClientEntry);
      closeMcpFn = closeMcpClient;

      const backendApp = createApp();

      const server = backendApp.listen(0, "127.0.0.1", () => {
        const address = server.address();
        activeBackendUrl = `http://127.0.0.1:${address.port}`;
        backendServer = server;
        console.log(`[Electron] Embedded backend running at ${activeBackendUrl}`);
        resolve(activeBackendUrl);
      });

      server.on("error", reject);
    } catch (err) {
      reject(err);
    }
  });
}

async function createWindow() {
  let startUrl = DEV_FRONTEND_URL;

  if (!isDev) {
    await startEmbeddedBackend();
    const outDir = path.join(__dirname, "..", "frontend", "out");
    const staticResult = await startStaticServer(outDir);
    staticServer = staticResult.server;
    startUrl = staticResult.url;
    console.log(`[Electron] Serving static Next.js build at ${startUrl}`);
  }

  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 500,
    height: 480,
    resizable: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    thickFrame: false,
    backgroundColor: "#00000000",
    autoHideMenuBar: true,
    title: "PlantCare Desktop — KSMAIOT",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  await mainWindow.loadURL(startUrl);

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("app:getInfo", () => {
  return {
    appName: app.getName(),
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    platform: process.platform,
    backendUrl: activeBackendUrl,
  };
});

ipcMain.handle("app:ping", (_event, message) => {
  return `Pong dari Electron Main (${new Date().toLocaleTimeString()}): ${message}`;
});

ipcMain.on("window:minimize", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (win) {
    win.minimize();
  }
});

ipcMain.on("window:close", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (win && !win.isDestroyed()) {
    win.close();
  } else {
    app.quit();
  }
});

app.whenReady().then(async () => {
  await createWindow();

  app.on("activate", async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on("before-quit", () => {
  if (closeMcpFn) {
    void closeMcpFn().catch(() => {});
    closeMcpFn = null;
  }
  if (backendServer) {
    backendServer.closeAllConnections?.();
    backendServer.close();
    backendServer = null;
  }
  if (staticServer) {
    staticServer.closeAllConnections?.();
    staticServer.close();
    staticServer = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
