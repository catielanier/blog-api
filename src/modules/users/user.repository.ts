import { User } from "./user.model.js";

import type { IUser, UserRole } from "./user.model.js";

import type { PaginationQueryDto } from "../../shared/dto/pagination.dto.js";

import { getPaginationOffset } from "../../shared/dto/pagination.dto.js";

interface CreateUserInput {
  email: string;
  username: string;
  passwordHash: string;
}

export class UserRepository {
  async create(input: CreateUserInput) {
    return User.create({
      email: input.email,
      username: input.username,
      password: input.passwordHash,
      role: "User",
      banned: false,
      joinDate: new Date(),
      authVersion: 0,
    });
  }

  async findById(id: string) {
    return User.findById(id).exec();
  }

  async findByIdWithPassword(id: string) {
    return User.findById(id).select("+password").exec();
  }

  async findByEmailWithPassword(email: string) {
    return User.findOne({ email }).select("+password").exec();
  }

  async findAll(query: PaginationQueryDto) {
    const [users, totalItems] = await Promise.all([
      User.find({})
        .sort({
          joinDate: -1,
          _id: -1,
        })
        .skip(getPaginationOffset(query))
        .limit(query.perPage)
        .exec(),

      User.countDocuments({}).exec(),
    ]);

    return {
      users,
      totalItems,
    };
  }

  async updateProfile(id: string, data: Partial<Pick<IUser, "username">>) {
    return User.findByIdAndUpdate(
      id,
      { $set: data },
      {
        returnDocument: "after",
        runValidators: true,
      },
    ).exec();
  }

  async changeEmail(id: string, email: string, authVersion: number) {
    return User.findOneAndUpdate(
      {
        _id: id,
        authVersion,
      },
      {
        $set: { email },
        $inc: { authVersion: 1 },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    ).exec();
  }

  async changePassword(id: string, passwordHash: string, authVersion: number) {
    return User.findOneAndUpdate(
      {
        _id: id,
        authVersion,
      },
      {
        $set: {
          password: passwordHash,
        },
        $inc: {
          authVersion: 1,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    ).exec();
  }

  async updateRole(id: string, role: UserRole) {
    return User.findByIdAndUpdate(
      id,
      {
        $set: { role },
        $inc: { authVersion: 1 },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    ).exec();
  }

  async updateBan(id: string, banned: boolean) {
    return User.findByIdAndUpdate(
      id,
      {
        $set: { banned },
        $inc: { authVersion: 1 },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    ).exec();
  }
}
