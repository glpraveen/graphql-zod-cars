import {
    getAllCars,
    getCarById,
    createCar,
    updateCar,
    deleteCar ,

}   from "../services/carService";
import { CreateCarInput, UpdateCarInput } from "../schemas/carSchema";

const carResolvers = {
    Query: {
        cars: () => getAllCars(),
        car: (_: any, args: { id: string }) => getCarById(args.id)
    },
    Mutation: {
        createCar: (_: any, args : { input: CreateCarInput }) => createCar(args.input),
        updateCar: (_: any, args : { id: string; input: UpdateCarInput }) => updateCar(args.id, args.input),
        deleteCar: (_: any, args: { id: string }) => deleteCar(args.id)
    }
};

export default carResolvers;