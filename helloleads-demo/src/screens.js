export const screens = {
  dashboard: { file: 'dashboard.png', alt: 'HelloLeads Dashboard with lead-stage counts and a sales funnel.' },
  lists: { file: 'lists.png', alt: 'HelloLeads Manage Lists with the list table and Create List control.' },
  leads: { file: 'leads.png', alt: 'HelloLeads View Leads & Customers with filters, search, and the leads table.' },
  calendar: { file: 'calendar.png', alt: 'HelloLeads Follow-up Calendar with activity filters and a monthly calendar.' },
};

// Target rectangles are measured in pixels on the 1440-by-900 captures.
export const steps = [
  {
    id: 'dashboard',
    screen: 'dashboard',
    target: [126, 301, 140, 41],
    title: 'See where your leads stand',
    text: 'Lead Stage shows how many leads are at each stage. Use the table or funnel to see where your pipeline needs attention.',
    hotspot: 'Continue to Manage Lists',
  },
  {
    id: 'lists',
    screen: 'lists',
    target: [1218, 226, 194, 32],
    title: 'Organize leads into lists',
    text: 'Choose Create List to group leads from an event, a source, or a team. The table shows how many records each list contains.',
    hotspot: 'Continue to Leads & Customers',
  },
  {
    id: 'leads',
    screen: 'leads',
    target: [235, 307, 150, 45],
    title: 'Review your leads and customers',
    text: 'The table brings lead names, organizations, lists, and stages together. Select a column heading to sort the records.',
    hotspot: 'Continue to Search',
  },
  {
    id: 'search-leads',
    screen: 'leads',
    target: [539, 252, 81, 32],
    title: 'Find a lead',
    text: 'Use Search to find a lead in this view. The filters above the table narrow the results by list, stage, or owner.',
    hotspot: 'Continue to the Follow-up Calendar',
  },
  {
    id: 'follow-ups',
    screen: 'calendar',
    target: [120, 180, 330, 15],
    title: 'Review your follow-up calendar',
    text: 'The monthly calendar shows what’s due. Select a day to see its activities in the panel on the right.',
    hotspot: 'Continue to calendar activity filters',
  },
  {
    id: 'calendar-filters',
    screen: 'calendar',
    target: [120, 251, 230, 36],
    title: 'Choose what appears on the calendar',
    text: 'Show on Calendar switches between lead follow-ups, to-dos, quotes, and invoices so you can focus on the work you need.',
    hotspot: 'Finish the guide',
  },
];
