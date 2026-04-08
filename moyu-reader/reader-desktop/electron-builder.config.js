module.exports = {
  appId: "com.moyu.reader",
  productName: "MoyuReader",
  directories: {
    output: "dist",
    buildResources: "build"
  },
  files: ["out/**"],
  extraResources: [
    {
      from: "../reader-backend/build/libs",
      to: "backend",
      filter: ["reader-backend-*.jar"]
    },
    {
      from: "resources/jre",
      to: "jre"
    },
    {
      from: "logo.ico",
      to: "logo.ico"
    }
  ],
  win: {
    target: ["nsis"],
    icon: "logo.ico",
    requestedExecutionLevel: "asInvoker"
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: "MoyuReader"
  }
}
