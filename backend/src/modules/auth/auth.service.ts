import prisma from "../../config/prisma";
import bcrypt from "bcrypt";
import { generateToken } from "../../utils/generateToken";
import { partnerRegistrationSchema, registerSchema } from "./auth.validation";
import { workerLimitForPartnerType } from "../partner/partner.constants";

export const registerUser = async (data: unknown) => {
  const registration = registerSchema.safeParse(data);
  if (!registration.success) {
    throw new Error(registration.error.issues[0]?.message || "Invalid registration details");
  }

  if (registration.data.role === "PARTNER") {
    const parsed = partnerRegistrationSchema.safeParse(registration.data);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || "Invalid Partner registration details");
    }

    const partnerData = parsed.data;
    const existingPartnerUser = await prisma.user.findUnique({
      where: { phone: partnerData.phone },
    });
    if (existingPartnerUser) throw new Error("User already exists");

    const hashedPassword = await bcrypt.hash(partnerData.password, 10);
    const user = await prisma.user.create({
      data: {
        name: partnerData.name,
        phone: partnerData.phone,
        password: hashedPassword,
        role: "PARTNER",
        partnerProfile: {
          create: {
            partnerType: partnerData.partnerType,
            status: "PENDING",
            workerLimit: workerLimitForPartnerType(partnerData.partnerType),
          },
        },
      },
    });

    const token = generateToken(user);
    const { password: _, ...safeUser } = user;

    return { token, user: safeUser };
  }

  const registrationData = registration.data;
  const existingUser = await prisma.user.findUnique({
    where: {
      phone: registrationData.phone,
    },
  });

  if (existingUser) {
    throw new Error("User already exists");
  }

  const hashedPassword = await bcrypt.hash(registrationData.password, 10);

  const user = await prisma.user.create({
    data: {
      name: registrationData.name,
      phone: registrationData.phone,
      password: hashedPassword,
      role: registrationData.role,
    },
  });

  const token = generateToken(user);

  const { password: _, ...safeUser } = user;

return {
  token,
  user: safeUser,
};
};

export const loginUser = async (
  phone: string,
  password: string
) => {
  const user = await prisma.user.findUnique({
    where: {
      phone,
    },
  });

  if (!user) {
    throw new Error("Invalid credentials");
  }

  if (!user.isActive) {
    throw new Error("Invalid credentials");
  }

  const isMatch = await bcrypt.compare(
    password,
    user.password
  );

  if (!isMatch) {
    throw new Error("Invalid credentials");
  }

  const token = generateToken(user);

  const { password: _, ...safeUser } = user;

 return {
  token,
  user: safeUser,
};
};
