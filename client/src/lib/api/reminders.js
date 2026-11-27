import http from './http';

export async function getReminderSettings(signal) {
  const { data } = await http.get('/api/users/reminders', { signal });
  return data.settings;
}

export async function saveReminderSettings(settings) {
  const { data } = await http.put('/api/users/reminders', settings);
  return data;
}
