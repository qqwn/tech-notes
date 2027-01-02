// Oldest first. An activity without a date stays at the end.
export const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999');

// Groups dated activities by year. `gap` is true when the next group is more than a year later.
export function activityYears(activities) {
  const byYear = Object.groupBy(activities.filter(({ date }) => date).sort(byDate), ({ date }) => date.slice(0, 4));
  const years = Object.keys(byYear).sort();
  return years.map((year, index) => ({
    year,
    gap: Number(years[index + 1]) - Number(year) > 1,
    items: byYear[year].map(({ date, title, summary = '' }) => ({
      date, month: Number(date.slice(5)) + '월', title, summary: summary.trim() === title.trim() ? '' : summary.trim(),
    })),
  }));
}
