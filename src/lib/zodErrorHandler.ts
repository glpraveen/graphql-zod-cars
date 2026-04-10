import { ZodError } from "zod";
import { GraphQLError } from "graphql";

export function handleZodError(error: ZodError): GraphQLError {
  const errorMessage = error.issues
    .map((err) => `${err.path.join(".")}: ${err.message}`)
    .join("; ");
  return new GraphQLError(`Validation Error: ${errorMessage}`);
}   