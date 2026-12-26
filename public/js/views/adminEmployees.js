import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHTML, ICONS, initials } from '../utils.js';

export function renderAdminEmployees(container, { toast }) {
  let employees = [];
  let departments = [];
  let shifts = [];
  let searchQ = '';
  const isAdmin = state.user?.role === 'admin';

  function openEmployeeModal(emp = null) {
    const modalRoot = document.getElementById('modal-root');
    const isEdit = Boolean(emp);
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-sheet">
          <div class="modal-header">
            <div class="modal-title">${isEdit ? 'Edit Employee' : 'Add New Employee'}</div>
            <button type="button" id="em-close" class="icon-btn">${ICONS.x}</button>
          </div>
          <form id="em-form" class="flex-col gap-3">
            <div class="grid grid-2">
              <div class="field">
                <label class="field-label">Full Name</label>
                <input id="em-name" class="input" value="${escapeHTML(emp?.name || '')}" required />
              </div>
              <div class="field">
                <label class="field-label">Employee ID</label>
                <input id="em-empid" class="input mono" placeholder="Auto (e.g. EMP-1007)" value="${escapeHTML(emp?.employeeId || '')}" ${isEdit ? 'readonly' : ''} />
              </div>
            </div>
            <div class="grid grid-2">
              <div class="field">
                <label class="field-label">Mobile Phone (E.164)</label>
                <input id="em-phone" class="input mono" placeholder="+919876543210" value="${escapeHTML(emp?.phone || '+91')}" required />
              </div>
              <div class="field">
                <label class="field-label">Job Title</label>
                <input id="em-title" class="input" placeholder="Software Engineer" value="${escapeHTML(emp?.title || '')}" />
              </div>
            </div>
            <div class="grid grid-3">
              <div class="field">
                <label class="field-label">Role</label>
                <select id="em-role" class="select">
                  ${['employee', 'manager', 'admin'].map((r) => `<option value="${r}" ${(emp?.role || 'employee') === r ? 'selected' : ''}>${r}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label class="field-label">Department</label>
                <select id="em-dept" class="select">
                  ${departments.map((d) => `<option value="${d.id}" ${emp?.departmentId === d.id ? 'selected' : ''}>${escapeHTML(d.name)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label class="field-label">Shift</label>
                <select id="em-shift" class="select">
                  ${shifts.map((s) => `<option value="${s.id}" ${emp?.shiftId === s.id ? 'selected' : ''}>${escapeHTML(s.name)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="flex gap-2 mt-2">
              <button type="button" id="em-cancel" class="btn btn-secondary w-full">Cancel</button>
              <button type="submit" class="btn btn-primary w-full">${isEdit ? 'Save Changes' : 'Create Employee'}</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const close = () => { modalRoot.innerHTML = ''; };
    modalRoot.querySelector('#em-close')?.addEventListener('click', close);
    modalRoot.querySelector('#em-cancel')?.addEventListener('click', close);
    modalRoot.querySelector('#em-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        name: modalRoot.querySelector('#em-name').value.trim(),
        employeeId: modalRoot.querySelector('#em-empid').value.trim(),
        phone: modalRoot.querySelector('#em-phone').value.trim(),
        title: modalRoot.querySelector('#em-title').value.trim(),
        role: modalRoot.querySelector('#em-role').value,
        departmentId: modalRoot.querySelector('#em-dept').value,
        shiftId: modalRoot.querySelector('#em-shift').value,
      };
      try {
        if (isEdit) {
          await api.updateEmployee(emp.id, payload);
          toast('Employee updated', 'success');
        } else {
          await api.createEmployee(payload);
          toast('Employee added to directory', 'success');
        }
        close();
        load();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function openDeptModal() {
    const modalRoot = document.getElementById('modal-root');
    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-sheet">
          <div class="modal-header">
            <div class="modal-title">Add Department</div>
            <button type="button" id="dm-close" class="icon-btn">${ICONS.x}</button>
          </div>
          <form id="dm-form" class="flex-col gap-3">
            <div class="field">
              <label class="field-label">Department Name</label>
              <input id="dm-name" class="input" placeholder="e.g., Customer Success" required />
            </div>
            <div class="field">
              <label class="field-label">Accent Color</label>
              <input id="dm-color" type="color" class="input" value="#4F46E5" style="height:44px;padding:4px;" />
            </div>
            <button type="submit" class="btn btn-primary w-full mt-2">Create Department</button>
          </form>
        </div>
      </div>
    `;
    modalRoot.querySelector('#dm-close')?.addEventListener('click', () => { modalRoot.innerHTML = ''; });
    modalRoot.querySelector('#dm-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.createDepartment({
          name: modalRoot.querySelector('#dm-name').value.trim(),
          color: modalRoot.querySelector('#dm-color').value,
        });
        modalRoot.innerHTML = '';
        toast('Department created', 'success');
        load();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function renderCards() {
    const grid = container.querySelector('#emp-grid');
    if (!grid) return;
    const filtered = employees.filter((u) => {
      const q = searchQ.toLowerCase();
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.employeeId.toLowerCase().includes(q) ||
        u.phone.includes(q) ||
        (u.department?.name || '').toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="card empty-state" style="grid-column:1 / -1;">
          <div class="empty-icon">${ICONS.users}</div>
          <div class="empty-title">No matching employees</div>
          <div class="empty-sub">Try a different search term or add a new employee.</div>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map((emp) => `
      <article class="emp-card ${emp.active === false ? 'inactive' : ''}">
        <div class="flex items-center gap-3">
          <div class="avatar" style="background:${escapeHTML(emp.department?.color || 'var(--brand-grad)')};">
            ${emp.avatarThumb ? `<img src="${emp.avatarThumb}" alt="${escapeHTML(emp.name)}" />` : initials(emp.name)}
          </div>
          <div style="min-width:0;flex:1;">
            <div style="font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(emp.name)}</div>
            <div style="font-size:12px;color:var(--text-muted);">${escapeHTML(emp.title || 'Team Member')}</div>
          </div>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <span class="badge badge-brand">${escapeHTML(emp.employeeId)}</span>
          <span class="badge badge-slate" style="text-transform:capitalize;">${escapeHTML(emp.role)}</span>
          <span class="badge ${emp.active === false ? 'badge-rose' : 'badge-emerald'}">${emp.active === false ? 'Inactive' : 'Active'}</span>
        </div>

        <div style="font-size:12.5px;color:var(--text-secondary);display:grid;gap:4px;">
          <div>Dept: <strong>${escapeHTML(emp.department?.name || 'Unassigned')}</strong></div>
          <div>Shift: <strong>${escapeHTML(emp.shift?.name || 'General')}</strong> <span class="mono" style="font-size:11.5px;color:var(--text-muted);">(${escapeHTML(emp.shift?.startTime || '')}–${escapeHTML(emp.shift?.endTime || '')})</span></div>
          <div class="mono" style="font-size:12px;color:var(--text-muted);">${escapeHTML(emp.phone)}</div>
          <div>Face ID: <strong style="color:${emp.faceEnrolled ? 'var(--emerald-text)' : 'var(--amber-text)'};">${emp.faceEnrolled ? 'Enrolled' : 'Pending'}</strong></div>
        </div>

        ${isAdmin ? `
          <div class="emp-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-edit="${emp.id}">Edit</button>
            <button type="button" class="btn btn-secondary btn-sm" data-reset-face="${emp.id}" ${!emp.faceEnrolled ? 'disabled' : ''}>Reset Face</button>
            <button type="button" class="btn btn-ghost btn-sm" data-toggle="${emp.id}" style="margin-left:auto;color:${emp.active === false ? 'var(--emerald-text)' : 'var(--rose-text)'};">
              ${emp.active === false ? 'Activate' : 'Deactivate'}
            </button>
          </div>
        ` : ''}
      </article>
    `).join('');

    grid.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const emp = employees.find((x) => x.id === btn.dataset.edit);
        if (emp) openEmployeeModal(emp);
      });
    });

    grid.querySelectorAll('[data-reset-face]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.resetFace(btn.dataset.resetFace);
          toast('Face enrollment reset — employee will re-enroll on next login', 'success');
          load();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    grid.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const emp = employees.find((x) => x.id === btn.dataset.toggle);
        if (!emp) return;
        try {
          await api.updateEmployee(emp.id, { active: emp.active === false });
          toast(`${emp.name} ${emp.active === false ? 'activated' : 'deactivated'}`, 'success');
          load();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function paint() {
    container.innerHTML = `
      <div class="flex-col gap-4">
        <section class="card card-compact">
          <div class="flex items-center justify-between flex-wrap gap-3">
            <input id="emp-search" class="input" type="search" style="max-width:320px;" placeholder="Search employees…" value="${escapeHTML(searchQ)}" />
            ${isAdmin ? `
              <div class="flex items-center gap-2 flex-wrap">
                <button type="button" id="add-dept-btn" class="btn btn-secondary btn-sm">${ICONS.plus} Department</button>
                <button type="button" id="add-emp-btn" class="btn btn-primary btn-sm">${ICONS.plus} Add Employee</button>
              </div>
            ` : ''}
          </div>
        </section>

        <section id="emp-grid" class="grid grid-3"></section>
      </div>
    `;

    container.querySelector('#emp-search')?.addEventListener('input', (e) => {
      searchQ = e.target.value;
      renderCards();
    });
    container.querySelector('#add-emp-btn')?.addEventListener('click', () => openEmployeeModal(null));
    container.querySelector('#add-dept-btn')?.addEventListener('click', openDeptModal);

    renderCards();
  }

  async function load() {
    container.innerHTML = `<div class="skeleton" style="height:260px;border-radius:22px;"></div>`;
    try {
      const res = await api.adminEmployees();
      employees = res.employees || [];
      departments = res.departments || [];
      shifts = res.shifts || [];
      paint();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  load();
}
