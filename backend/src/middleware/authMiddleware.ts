import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../config/prisma";

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: string;
  };
}

export const authMiddleware = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: "No token provided",
      });
    }

    const token = authHeader.split(" ")[1];

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    const decoded = jwt.verify(token, secret);
    if (typeof decoded === "string") {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    const userId: unknown = decoded.userId;
    const role: unknown = decoded.role;
    if (typeof userId !== "string" || !userId.trim() || typeof role !== "string") {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, isActive: true },
    });
    if (
      !user || user.role !== role ||
      (user.role === "MINI_ADMIN" && !user.isActive)
    ) {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    req.user = { userId: user.id, role: user.role };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid token",
    });
  }
};
