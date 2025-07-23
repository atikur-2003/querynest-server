const express = require("express");
const cors = require("cors");
const app = express();
const port = process.env.PORT || 5000;
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

// Middleware
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.g93sy5b.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();

    const db = client.db("QueryNestDB");
    const queryCollection = db.collection("queries");
    const recommendationsCollection = db.collection("recommendations");

    //post api to save queries
    app.post("/queries", async (req, res) => {
      const newQuery = req.body;
      const result = await queryCollection.insertOne(newQuery);
      res.send(result);
    });

    //get all queries or queries by a user
    app.get("/queries", async (req, res) => {
      try {
        const email = req.query.email;

        const filter = email ? { userEmail: email } : {};
        const result = await queryCollection
          .find(filter)
          .sort({ timestamp: -1 })
          .toArray();

        res.send(result);
      } catch (error) {
        console.error("Failed to fetch queries:", error);
        res.status(500).send({ message: "Server Error" });
      }
    });

    //get query by id
    app.get("/queries/:id", async (req, res) => {
      try {
        const id = req.params.id;
        const query = { _id: new ObjectId(id) };

        const result = await queryCollection.findOne(query);

        if (!result) {
          return res.status(404).send({ message: "Query not found" });
        }

        res.send(result);
      } catch (error) {
        console.error("Error fetching query by ID:", error);
        res.status(500).send({ message: "Server Error" });
      }
    });

    //post a recommendation
    app.post("/recommendations", async (req, res) => {
      try {
        const data = req.body;

        // Insert the recommendation
        const result = await recommendationsCollection.insertOne({
          ...data,
          createdAt: new Date(),
        });

        // Increment recommendationCount in the query
        const updateResult = await queryCollection.updateOne(
          { _id: new ObjectId(data.queryId) },
          { $inc: { recommendationCount: 1 } }
        );

        res.send({
          insertedId: result.insertedId,
          updated: updateResult.modifiedCount,
        });
      } catch (err) {
        console.error("Failed to add recommendation", err);
        res.status(500).send({ message: "Server error" });
      }
    });

    //get all recommendations of a query
    app.get("/recommendations/:queryId", async (req, res) => {
      try {
        const queryId = req.params.queryId;
        const result = await recommendationsCollection
          .find({ queryId })
          .sort({ createdAt: -1 })
          .toArray();
        res.send(result);
      } catch (err) {
        res.status(500).send({ message: "Error fetching recommendations" });
      }
    });

    

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
