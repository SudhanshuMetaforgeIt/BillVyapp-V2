export const SERVICES_CSV_HEADERS =
  'Service Name,Category,Price,Duration (Minutes),Gender,Description\n';

export const SERVICES_CSV_TEMPLATE = SERVICES_CSV_HEADERS + [
  'Haircut,Hair,399.00,30,MALE,"Haircut, wash and styling"',
  'Haircut,Hair,699.00,45,FEMALE,Haircut with wash and blow dry',
  'Head Massage,Massage,299.00,20,UNISEX,Relaxing head massage',
  'Style Consultation,Consultation,250.00,15,OTHER,',
].join('\n') + '\n';

export function downloadServicesTemplate() {
  const encodedUri = `data:text/csv;charset=utf-8,${encodeURIComponent(SERVICES_CSV_TEMPLATE)}`;
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', 'services_sample_template.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

