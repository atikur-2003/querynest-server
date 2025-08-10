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
    // await client.connect();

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

    // GET /queries/search?name=someProduct
    app.get("/queries/search", async (req, res) => {
      try {
        const name = req.query.name;

        let filter = {};
        if (name) {
          filter = {
            productName: { $regex: name, $options: "i" }, // case-insensitive
          };
        }

        const result = await queryCollection.find(filter).toArray();
        res.send(result);
      } catch (error) {
        console.error("Search error:", error);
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

    // Get 6 most recent queries
    app.get("/recent-queries", async (req, res) => {
      try {
        const recentQueries = await queryCollection
          .find()
          .sort({ createdAt: -1 })
          .limit(6)
          .toArray();

        res.send(recentQueries);
      } catch (err) {
        console.error("Failed to fetch recent queries", err);
        res.status(500).send({ message: "Server error" });
      }
    });

    // Update Query by ID
    app.put("/queries/:id", async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;

      try {
        const result = await queryCollection.updateOne(
          { _id: new ObjectId(id) },
          {
            $set: {
              ...updatedData,
              updatedAt: new Date(),
            },
          }
        );

        res.send(result);
      } catch (error) {
        console.error("Failed to update query:", error);
        res.status(500).send({ message: "Update failed" });
      }
    });

    //delete a query by ID
    app.delete("/queries/:id", async (req, res) => {
      try {
        const id = req.params.id;

        const result = await queryCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (result.deletedCount === 1) {
          res.send({ message: "Query deleted successfully", deletedCount: 1 });
        } else {
          res.status(404).send({ message: "Query not found", deletedCount: 0 });
        }
      } catch (error) {
        console.error("Error deleting query:", error);
        res.status(500).send({ message: "Server error" });
      }
    });

    //post a recommendation
    app.post("/recommendations", async (req, res) => {
      try {
        const data = req.body;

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

    // GET all recommendations
    app.get("/recommendations", async (req, res) => {
      try {
        const recommendations = await recommendationsCollection
          .find()
          .toArray();
        res.status(200).json(recommendations);
      } catch (error) {
        console.error("Error fetching recommendations:", error);
        res.status(500).json({ message: "Failed to fetch recommendations" });
      }
    });

    // get recommendation by id
    app.get("/recommendations/:id", async (req, res) => {
      try {
        const id = req.params.id;
        const recommendation = await recommendationsCollection.findOne({
          _id: new ObjectId(id),
        });

        if (!recommendation) {
          return res.status(404).send({ message: "Recommendation not found" });
        }

        res.send(recommendation);
      } catch (error) {
        res.status(500).send({ message: "Server error", error });
      }
    });

    //get all recommendations of a query
    app.get("/recommendations/query/:queryId", async (req, res) => {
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

    //get recommendation by user email
    app.get("/my-recommendations", async (req, res) => {
      try {
        const email = req.query.email;
        const result = await recommendationsCollection
          .find({
            recommenderEmail: email,
          })
          .sort({ createdAt: -1 })
          .toArray();
        res.send(result);
      } catch (error) {
        console.error("Failed to fetch recommendations:", error);
        res.status(500).send({ message: "Server Error" });
      }
    });

    // Get all recommendations for the current user's queries
    app.get("/recommendations-for-me/:email", async (req, res) => {
      try {
        const userEmail = req.params.email;

        // Step 1: Find all queries made by this user
        const userQueries = await queryCollection.find({ userEmail }).toArray();
        const queryIds = userQueries.map((query) => query._id.toString());

        // Step 2: Find all recommendations that reference those queryIds
        const recommendations = await recommendationsCollection
          .find({ queryId: { $in: queryIds } })
          .toArray();

        res.send(recommendations);
      } catch (err) {
        console.error("Failed to fetch recommendations for user", err);
        res.status(500).send({ message: "Server error" });
      }
    });

    //delete a recommendation
    app.delete("/recommendations/:id", async (req, res) => {
      try {
        const id = req.params.id;
        const queryId = req.query.queryId;

        // Delete the recommendation
        const deleteResult = await recommendationsCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (deleteResult.deletedCount === 1) {
          // Decrease recommendation count
          await queryCollection.updateOne(
            { _id: new ObjectId(queryId) },
            { $inc: { recommendationCount: -1 } }
          );

          res.send({ success: true, message: "Recommendation deleted" });
        } else {
          res
            .status(404)
            .send({ success: false, message: "Recommendation not found" });
        }
      } catch (error) {
        console.error("Error deleting recommendation:", error);
        res.status(500).send({ success: false, message: "Server error" });
      }
    });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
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
