const webpack = require("webpack");

module.exports = {
  // The interface supports English (Moment built-in) and Simplified Chinese.
  // Keep the Chinese locale available without shipping every unused locale.
  configureWebpack: {
    plugins: [
      new webpack.ContextReplacementPlugin(/moment[\\/]locale$/, /^\.\/zh-cn(?:\.js)?$/),
      new webpack.DefinePlugin({ __WEEKTODO_DIAGNOSTICS__: JSON.stringify(Boolean(process.env.VUE_APP_SENTRY_DNS)) }),
    ],
  },
  publicPath: process.env.WEEKTODO_PUBLIC_PATH || "/", 
  pluginOptions: {
    electronBuilder: {
      nodeIntegration: true,
      customFileProtocol: './',
      builderOptions: {
        appId: "weektodo-app.netlify.app",
        productName: "WeekToDo",
        publish: ["github"],
        linux: {
          category: "Utility",
          description: "Free and Open Source Minimalist Weekly Planner and To Do list App focused on privacy.",
          target: ["deb", "rpm", "pacman","AppImage"],
          icon: "build/icon.icns",
        },
        win: {
          target: ["nsis"],
        },
        mac: {
          category: "public.app-category.productivity",
          target: ["dmg", "pkg"],
        },
      },
    },
  }
};
