import prisma from "../lib/prisma";
import { Car } from "@prisma/client";
import { 
    createCarInputSchema ,
    updateCarInputSchema,
    CreateCarInput,
    UpdateCarInput  
} from "../schemas/carSchema";
import { handleZodError } from "../lib/zodErrorHandler";
import { ZodError } from "zod";
import { tr } from "zod/locales";


// --- Queries
export const  getAllCars= (): Promise<Car[]> => {
    try {
        return prisma.car.findMany({orderBy: {id: "asc"}});
    } catch (error) {
        if (error instanceof ZodError) {
            throw handleZodError(error);
        }
        throw error; // Re-throw other unexpected errors
    }
};

export const getCarById = (carid: string): Promise<Car | null> => {
    try {         
        return prisma.car.findUnique({ where: { id: parseInt(carid, 10) } });
    } catch (error) {
        if (error instanceof ZodError) {
            throw handleZodError(error);
        }
        throw error; // Re-throw other unexpected errors
    }
}

// ---- Mutations
export const createCar = (input: CreateCarInput): Promise<Car> => {
    // Validate input using Zod schema
    try {   
    const validatedInput = createCarInputSchema.parse(input);
    return prisma.car.create({ data: validatedInput });
    } catch (error) {
        if (error instanceof ZodError) {
            throw handleZodError(error);
        }
        throw error; // Re-throw other unexpected errors
    }
};

export const updateCar = (carid: string, input: UpdateCarInput): Promise<Car> => {
    // Validate input using Zod schema
    try {
        const validatedInput = updateCarInputSchema.parse(input);
            return prisma.car.update({
        where: { id: parseInt(carid, 10) },
        data: validatedInput
    });
    } catch (error) {
        if (error instanceof ZodError) {
            throw handleZodError(error);
        }
        throw error; // Re-throw other unexpected errors
    }                                                       

};

export const deleteCar = (carid: string): Promise<boolean> => {
    try {   
    return prisma.car.delete({ where: { id: parseInt(carid, 10) } })
        .then(() => true)
        .catch(() => false);
    } catch (error) {
        if (error instanceof ZodError) {
            throw handleZodError(error);
        }
        throw error; // Re-throw other unexpected errors
    }   
};