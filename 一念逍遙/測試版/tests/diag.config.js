const c=require("./playwright.config.js");
module.exports={...c,testMatch:["calc-ui.spec.js","calc-tools.spec.js"],reporter:[["line"]],timeout:120000,workers:3,projects:c.projects.filter(p=>p.name==="webkit")};
