import {gql} from 'graphql-tag';

export const schema = gql`

type Car {
  id: ID!
  make: String!
  model: String!
  year: Int!
}

input CreateCarInput {
  make: String!
  model: String!
  year: Int!
}

input UpdateCarInput {
  make: String
  model: String
  year: Int
}   

type Query {
    cars: [Car!]!   
    car(id: ID!): Car
}

type Mutation {
    createCar(input: CreateCarInput!): Car!
    updateCar(id: ID!, input: UpdateCarInput!): Car!
    deleteCar(id: ID!): Boolean!
}
`;
export default schema;