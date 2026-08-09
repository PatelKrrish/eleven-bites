const RESTRICTED_WORDS = [
  "spam", "admin", "owner", "staff", "moderator", "system", "support",
  "abuse", "offensive", "badword", "fuck", "shit", "ass", "bitch", "crap",
  "bastard", "dick", "pussy", "cunt", "nigger", "faggot", "dummy", "trash",
  "testuser", "test", "demo", "fake", "placeholder", "anonymous"
];

export function validateName(name: string, customRestrictedWords?: string[]): { isValid: boolean; error?: string } {
  const trimmed = name.trim();
  
  if (!trimmed) {
    return { isValid: false, error: "Name is required." };
  }
  
  if (trimmed.length < 2) {
    return { isValid: false, error: "Name must be at least 2 characters long." };
  }
  
  if (trimmed.length > 50) {
    return { isValid: false, error: "Name cannot exceed 50 characters." };
  }

  // Check for HTML/Script content explicitly to show detailed error
  if (/<[^>]*>/g.test(trimmed)) {
    return { isValid: false, error: "Name cannot contain HTML or script content." };
  }

  // Check for links/URLs explicitly to show detailed error
  if (/(https?:\/\/|www\.)/i.test(trimmed)) {
    return { isValid: false, error: "Name cannot contain URLs or links." };
  }

  // Reject domain-like patterns (e.g., word.extension)
  if (/\.[a-zA-Z]{2,6}\b/.test(trimmed)) {
    return { isValid: false, error: "Name cannot contain web domains or links." };
  }

  // Reject names containing consecutive spaces or special characters
  if (/[\s'\-\.]{2,}/.test(trimmed)) {
    return { isValid: false, error: "Name cannot contain consecutive spaces or special characters." };
  }

  // Reject names containing numbers or general symbols, allowing only letters, spaces, hyphens, periods, and apostrophes
  const nameRegex = /^[\p{L}\p{M}\s'\-\.]+$/u;
  if (!nameRegex.test(trimmed)) {
    return { isValid: false, error: "Name can only contain letters, spaces, hyphens, periods, and apostrophes (no numbers or symbols allowed)." };
  }

  // Check restricted words
  const lowerName = trimmed.toLowerCase();
  const listToUse = customRestrictedWords || RESTRICTED_WORDS;
  for (const word of listToUse) {
    const trimmedWord = word.trim().toLowerCase();
    if (trimmedWord && lowerName.includes(trimmedWord)) {
      return { isValid: false, error: "Please enter an appropriate name." };
    }
  }

  return { isValid: true };
}

export function validatePhone(phone: string): { isValid: boolean; error?: string } {
  const trimmed = phone.trim();
  if (!trimmed) {
    return { isValid: false, error: "Phone number is required." };
  }
  // Valid Indian 10-digit mobile number: starts with 6, 7, 8, or 9, followed by 9 digits
  const phoneRegex = /^[6-9]\d{9}$/;
  if (!phoneRegex.test(trimmed)) {
    return { isValid: false, error: "Please enter a valid 10-digit Indian phone number starting with 6, 7, 8, or 9." };
  }
  return { isValid: true };
}

