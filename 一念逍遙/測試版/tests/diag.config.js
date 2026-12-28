const c=require("./playwright.config.js");
module.exports={...c,testMatch:["diag.spec.js"],reporter:[["line"]],timeout:120000,workers:3,projects:c.projects.filter(p=>p.name==="webkit")};
