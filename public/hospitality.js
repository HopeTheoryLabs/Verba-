'use strict';

function buildHospitalityMailto(data) {
  const field = (name) => String(data.get(name) || '').trim();
  const body = [
    'Hello Hope Theory Labs,',
    '',
    'I would like to discuss a Verba hospitality demo.',
    'Name: ' + field('name'),
    'Work email: ' + field('email'),
    'Business: ' + field('business'),
    'Business type: ' + field('type'),
    'Languages or scenario: ' + (field('languages') || 'Not specified'),
  ].join('\n');
  return 'mailto:hopetheorylabs@gmail.com?subject=' +
    encodeURIComponent('Verba hospitality demo enquiry') + '&body=' + encodeURIComponent(body);
}

const form = document.getElementById('demo-form');
const status = document.getElementById('form-status');
const fields = document.getElementById('demo-fields');

if (form instanceof HTMLFormElement && fields instanceof HTMLFieldSetElement && status) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const mailto = buildHospitalityMailto(new FormData(form));
    status.textContent = 'Your email app should open with a draft. Review and send it there. If it does not open, email hopetheorylabs@gmail.com.';
    window.location.href = mailto;
  });
  fields.disabled = false;
}
