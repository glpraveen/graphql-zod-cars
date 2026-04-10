import "dotenv/config";
import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";
import { schema } from "./data/schema";
import  carResolvers  from "./resolvers/carResolvers";

async function startServer() {  
    const server = new ApolloServer({
        typeDefs: schema,
        resolvers: [carResolvers]
    });

    const { url } = await startStandaloneServer(server, {
        listen: { port: 4010 }
    });

    console.log(`🚀 Server ready at ${url}`);
}

startServer().catch((error) => {
    console.error("Error starting server:", error);
    process.exit(1);
});     