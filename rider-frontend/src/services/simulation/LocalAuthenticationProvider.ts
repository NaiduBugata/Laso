import { LocalSimulationService } from "./LocalSimulationService";

export interface LocalRegistrationDetails {
  name: string;
  email: string;
  countryCode: string;
  countryIso2: string;
}

export interface LocalPhoneIdentity {
  countryCode: string;
  countryIso2: string;
}

export const LocalAuthenticationProvider = {
  verify(
    mobileNumber: string,
    verificationCode: string,
    registration?: LocalRegistrationDetails,
    phoneIdentity?: LocalPhoneIdentity,
  ) {
    if (!mobileNumber.trim()) {
      throw new Error("Enter a mobile number to continue.");
    }
    if (!verificationCode.trim()) {
      throw new Error("Enter your verification code to continue.");
    }

    const normalizedMobileNumber = mobileNumber.trim();
    if (registration && LocalSimulationService.hasLocalAccount(normalizedMobileNumber)) {
      throw new Error("An account already exists for this mobile number.");
    }

    LocalSimulationService.setDemoProfile(normalizedMobileNumber, {
      ...(registration || {}),
      ...(phoneIdentity || {}),
      normalizedMobileNumber,
    });
    return LocalSimulationService.getSnapshot().profile;
  },
};
