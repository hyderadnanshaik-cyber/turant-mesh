// Emergency contacts stored in localStorage — zero backend, 100% offline

export interface Contact {
  id: string;
  name: string;
  phone: string;
}

const CONTACTS_KEY = "turant.emergencyContacts.v1";

export const contactsStore = {
  getAll(): Contact[] {
    try {
      return JSON.parse(localStorage.getItem(CONTACTS_KEY) || "[]");
    } catch { return []; }
  },
  add(contact: Omit<Contact, "id">): Contact {
    const contacts = contactsStore.getAll();
    const full: Contact = { ...contact, id: crypto.randomUUID() };
    contacts.push(full);
    localStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
    return full;
  },
  remove(id: string): void {
    const updated = contactsStore.getAll().filter((c) => c.id !== id);
    localStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
  },
  // SMS URI — works offline, opens native phone SMS app
  buildSmsLink(phone: string, message: string): string {
    return `sms:${phone}?body=${encodeURIComponent(message)}`;
  },
  // Specialized emergency SMS with network-aware location
  buildEmergencySms(phone: string, content: string, lat?: number, lon?: number): string {
    const isOnline = typeof navigator !== "undefined" && navigator.onLine;
    let locationPart = "";
    if (lat !== undefined && lon !== undefined) {
      locationPart = isOnline 
        ? `\nLOC: https://www.google.com/maps?q=${lat},${lon}`
        : `\nGPS: ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    }
    const body = `🚨 TURANT SOS: ${content}${locationPart}\nTime: ${new Date().toLocaleTimeString()}`;
    return this.buildSmsLink(phone, body);
  }
};
