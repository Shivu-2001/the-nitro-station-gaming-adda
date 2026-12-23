/**
 * Utility to calculate dynamic store open/closed status
 * Default hours: 11:00 AM to 11:00 PM (11:00 to 23:00)
 */

export function getStoreStatus(openHour: number = 11, closeHour: number = 23): {
  isOpen: boolean;
  statusText: string;
} {
  const now = new Date();
  const currentHour = now.getHours();
  const isOpen = currentHour >= openHour && currentHour < closeHour;

  return {
    isOpen,
    statusText: isOpen ? 'Store Open' : 'Store Closed'
  };
}
