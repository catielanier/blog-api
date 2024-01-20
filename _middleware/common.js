const bodyParser = require("body-parser");
const cors = require("cors");

const corsOptions = {
  origin: [
    "https://blog.coreylanier.com",
    "https://coreylanier.com",
    "https://www.coreylanier.com",
    "https://catielanier.ca",
    "https://www.catielanier.ca",
    "https://blog.catielanier.ca",
  ],
};

exports.handleBodyRequestParsing = (router) => {
  router.use(bodyParser.urlencoded({ extended: true }));
  router.use(bodyParser.json());
  router.use(cors(corsOptions));
};
