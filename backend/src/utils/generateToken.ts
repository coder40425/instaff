import jwt from "jsonwebtoken";
import type { User } from "@prisma/client";

export const generateToken = (user: Pick<User, "id" | "role">) => {
  if (!user.id.trim()) throw new Error("Cannot create a token without a persisted user ID.");
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured.");

  return jwt.sign(
    { userId: user.id, role: user.role },
    secret,
    { expiresIn: "7d" }
  );
};
