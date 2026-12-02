import { prisma } from '../config/prisma';
import { hashPassword, comparePassword } from '../utils/password';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  TokenPayload,
} from '../utils/jwt';
import { generateOTPCode, hashOTP, verifyOTPHash, sendOTPEmail } from '../utils/otp';
import { DeviceInfo, calculateISTTheme } from '../utils/geo';
import { ENV } from '../config/env';

function createAuthError(message: string, statusCode: number): Error & { statusCode: number } {
  const err = new Error(message) as Error & { statusCode: number };
  err.statusCode = statusCode;
  return err;
}

export class AuthService {
  async register(
    data: {
      email: string;
      username: string;
      password: string;
      displayName: string;
    },
    deviceInfo: DeviceInfo
  ) {
    const normalizedEmail = data.email.toLowerCase().trim();
    const normalizedUsername = data.username.trim();
    const trimmedDisplayName = data.displayName.trim();

    const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingEmail) {
      throw createAuthError('An account with this email already exists.', 409);
    }

    const existingUsername = await prisma.user.findUnique({ where: { username: normalizedUsername } });
    if (existingUsername) {
      throw createAuthError('This username is already taken. Please choose another.', 409);
    }

    const passwordHash = await hashPassword(data.password);

    // Initial theme according to IST
    const initialTheme = calculateISTTheme();

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        username: normalizedUsername,
        passwordHash,
        role: 'USER',
        isEmailVerified: true,
        profile: {
          create: {
            displayName: trimmedDisplayName,
          },
        },
        preference: {
          create: {
            theme: initialTheme,
          },
        },
        trustedDevices: {
          create: {
            deviceFingerprint: deviceInfo.deviceFingerprint,
            browserName: deviceInfo.browserName,
            browserVersion: deviceInfo.browserVersion,
            osName: deviceInfo.osName,
            deviceType: deviceInfo.deviceType,
          },
        },
      },
      include: {
        profile: true,
        preference: true,
      },
    });

    return {
      userId: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      message: 'Registration successful. You can now sign in with your account.',
    };
  }

  async login(
    data: { emailOrUsername: string; password: string },
    deviceInfo: DeviceInfo
  ) {
    const identifier = data.emailOrUsername.trim();
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier.toLowerCase() },
          { username: identifier },
        ],
      },
      include: {
        profile: true,
        preference: true,
      },
    });

    if (!user) {
      // Record failed attempt
      await prisma.loginHistory.create({
        data: {
          attemptedEmail: identifier,
          ipAddress: deviceInfo.ipAddress,
          browserName: deviceInfo.browserName,
          browserVersion: deviceInfo.browserVersion,
          osName: deviceInfo.osName,
          deviceType: deviceInfo.deviceType,
          deviceModel: deviceInfo.deviceModel,
          city: deviceInfo.city,
          state: deviceInfo.state,
          country: deviceInfo.country,
          isSuccess: false,
          failureReason: 'User not found',
        },
      });
      throw createAuthError('Invalid email or password.', 401);
    }

    if (!user.isActive) {
      throw createAuthError('This account has been deactivated. Please contact support.', 403);
    }

    const isPasswordValid = await comparePassword(data.password, user.passwordHash);
    if (!isPasswordValid) {
      await prisma.loginHistory.create({
        data: {
          userId: user.id,
          attemptedEmail: user.email,
          ipAddress: deviceInfo.ipAddress,
          browserName: deviceInfo.browserName,
          browserVersion: deviceInfo.browserVersion,
          osName: deviceInfo.osName,
          deviceType: deviceInfo.deviceType,
          deviceModel: deviceInfo.deviceModel,
          city: deviceInfo.city,
          state: deviceInfo.state,
          country: deviceInfo.country,
          isSuccess: false,
          failureReason: 'Invalid credentials',
        },
      });
      throw createAuthError('Invalid email or password.', 401);
    }

    // Determine Theme according to IST login rule:
    // 5 AM to 12 PM -> Light theme; other times -> Dark theme
    // If user preference is 'AUTO', apply IST theme; if user explicitly set 'DARK' or 'LIGHT', honor their persisted manual preference
    let activeTheme = user.preference?.theme || 'AUTO';
    if (activeTheme === 'AUTO') {
      activeTheme = calculateISTTheme();
    }

    // Record Successful Login History
    await prisma.loginHistory.create({
      data: {
        userId: user.id,
        attemptedEmail: user.email,
        ipAddress: deviceInfo.ipAddress,
        browserName: deviceInfo.browserName,
        browserVersion: deviceInfo.browserVersion,
        osName: deviceInfo.osName,
        deviceType: deviceInfo.deviceType,
        deviceModel: deviceInfo.deviceModel,
        city: deviceInfo.city,
        state: deviceInfo.state,
        country: deviceInfo.country,
        isSuccess: true,
      },
    });

    // Update or add device record for session security history
    await prisma.trustedDevice.upsert({
      where: {
        userId_deviceFingerprint: {
          userId: user.id,
          deviceFingerprint: deviceInfo.deviceFingerprint,
        },
      },
      create: {
        userId: user.id,
        deviceFingerprint: deviceInfo.deviceFingerprint,
        browserName: deviceInfo.browserName,
        browserVersion: deviceInfo.browserVersion,
        osName: deviceInfo.osName,
        deviceType: deviceInfo.deviceType,
      },
      update: {
        lastUsedAt: new Date(),
      },
    });

    const tokenPayload: TokenPayload = {
      userId: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken(tokenPayload);

    // Save session
    const sessionExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await prisma.userSession.create({
      data: {
        userId: user.id,
        refreshToken,
        deviceFingerprint: deviceInfo.deviceFingerprint,
        userAgent: `${deviceInfo.browserName} on ${deviceInfo.osName}`,
        ipAddress: deviceInfo.ipAddress,
        expiresAt: sessionExpiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        profile: user.profile,
        preference: {
          ...user.preference,
          activeTheme,
        },
      },
    };
  }

  async forgotPassword(email: string, deviceInfo: DeviceInfo) {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    let devOtp: string | undefined;
    if (user && user.isActive) {
      const rawOtp = generateOTPCode();
      const otpHash = hashOTP(rawOtp);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      await prisma.oTPVerification.create({
        data: {
          userId: user.id,
          email: user.email,
          otpHash,
          purpose: 'PASSWORD_RESET',
          deviceFingerprint: deviceInfo.deviceFingerprint,
          expiresAt,
        },
      });

      await sendOTPEmail(user.email, rawOtp, 'PASSWORD_RESET');
      if (ENV.NODE_ENV === 'development') {
        devOtp = rawOtp;
      }
    }

    return {
      success: true,
      message: 'If an active account exists with that email, a 6-digit password recovery code has been sent.',
      devOtp,
    };
  }

  async resetPassword(data: { email: string; otp: string; newPassword: string }) {
    const normalizedEmail = data.email.toLowerCase().trim();
    const record = await prisma.oTPVerification.findFirst({
      where: {
        email: normalizedEmail,
        purpose: 'PASSWORD_RESET',
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      throw createAuthError('Invalid or expired recovery code. Please request a new code.', 400);
    }

    if (record.attempts >= 5) {
      throw createAuthError('Maximum recovery attempts exceeded. Please request a new code.', 429);
    }

    const isValid = verifyOTPHash(data.otp.trim(), record.otpHash);
    if (!isValid) {
      await prisma.oTPVerification.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw createAuthError('Invalid recovery code. Please check and try again.', 400);
    }

    const newPasswordHash = await hashPassword(data.newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.oTPVerification.update({
        where: { id: record.id },
        data: { isUsed: true },
      });

      if (record.userId) {
        await tx.user.update({
          where: { id: record.userId },
          data: {
            passwordHash: newPasswordHash,
            isEmailVerified: true,
          },
        });

        await tx.userSession.updateMany({
          where: { userId: record.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    });

    return {
      success: true,
      message: 'Your password has been reset successfully. Please sign in with your new password.',
    };
  }

  async refresh(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken);

    const session = await prisma.userSession.findFirst({
      where: {
        refreshToken,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        user: {
          include: { profile: true, preference: true },
        },
      },
    });

    if (!session || !session.user || !session.user.isActive) {
      throw createAuthError('Session invalid, revoked, or expired. Please sign in again.', 401);
    }

    const tokenPayload: TokenPayload = {
      userId: session.user.id,
      email: session.user.email,
      username: session.user.username,
      role: session.user.role,
    };

    const newAccessToken = generateAccessToken(tokenPayload);
    const newRefreshToken = generateRefreshToken(tokenPayload);

    // Rotate refresh token
    await prisma.userSession.update({
      where: { id: session.id },
      data: {
        refreshToken: newRefreshToken,
        lastActiveAt: new Date(),
      },
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      user: {
        id: session.user.id,
        email: session.user.email,
        username: session.user.username,
        role: session.user.role,
        profile: session.user.profile,
        preference: session.user.preference,
      },
    };
  }

  async logout(refreshToken: string) {
    await prisma.userSession.updateMany({
      where: { refreshToken },
      data: { revokedAt: new Date() },
    });
    return { success: true, message: 'Logged out successfully.' };
  }

  async getActiveSessions(userId: string) {
    return prisma.userSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastActiveAt: 'desc' },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        lastActiveAt: true,
      },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    await prisma.userSession.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  async getTrustedDevices(userId: string) {
    return prisma.trustedDevice.findMany({
      where: { userId },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  async removeTrustedDevice(userId: string, deviceId: string) {
    await prisma.trustedDevice.deleteMany({
      where: { id: deviceId, userId },
    });
    return { success: true };
  }

  async getLoginHistory(userId: string) {
    return prisma.loginHistory.findMany({
      where: { userId },
      orderBy: { timestamp: 'desc' },
      take: 20,
    });
  }

  async updateUserPreference(
    userId: string,
    data: {
      theme?: string;
      preferredLanguage?: string;
      emailNotifications?: boolean;
      autoPlayNext?: boolean;
      defaultQuality?: string;
    }
  ) {
    return prisma.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        ...data,
      },
      update: {
        ...data,
      },
    });
  }
}

export const authService = new AuthService();

