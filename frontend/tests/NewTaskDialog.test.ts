import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';

import RichTextEditor from '@/components/RichTextEditor.vue';
import AppButton from '@/components/ui/AppButton.vue';
import NewTaskDialog from '@/features/tasks/NewTaskDialog.vue';
import { buildI18n } from '@/i18n';
import { useTasksStore } from '@/stores/tasks';

import { TEAM_ID } from './helpers';

function setup(status: 'future' | 'stuck' | 'active' | 'done' = 'active') {
  const pinia = createPinia();
  setActivePinia(pinia);
  const store = useTasksStore();
  const wrapper = mount(NewTaskDialog, {
    global: { plugins: [buildI18n(), pinia] },
    props: { open: true, status, members: [], teamId: TEAM_ID },
    attachTo: document.body,
  });
  const addButton = () =>
    wrapper.findAllComponents(AppButton).find((b) => b.text() === 'Add task')!;
  const type = async (html: string) => {
    wrapper.findComponent(RichTextEditor).vm.$emit('update:modelValue', html);
    await flushPromises();
  };
  return { store, wrapper, addButton, type };
}

describe('NewTaskDialog', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('offers the four columns, with the given one picked', async () => {
    const { wrapper } = setup('done');
    await flushPromises();

    const radios = wrapper.findAll('input[type="radio"]');
    expect(radios.map((r) => r.element.closest('label')?.textContent?.trim())).toEqual([
      'Future',
      'Stuck',
      'Active',
      'Done',
    ]);
    expect(radios.map((r) => (r.element as HTMLInputElement).checked)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(wrapper.get('legend').text()).toBe('Column');
    wrapper.unmount();
  });

  it('adds nothing until the task has text', async () => {
    const { store, addButton, type, wrapper } = setup();
    const create = vi.spyOn(store, 'create').mockResolvedValue();
    await flushPromises();
    expect(addButton().props('disabled')).toBe(true);

    await type('<p>   </p>');
    expect(addButton().props('disabled')).toBe(true);
    await type('<p>Ship it</p>');
    expect(addButton().props('disabled')).toBe(false);
    expect(create).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('adds the task to the picked column, then closes', async () => {
    const { store, addButton, type, wrapper } = setup('active');
    const create = vi.spyOn(store, 'create').mockResolvedValue();
    await flushPromises();
    await type('<p>Ship it</p>');
    await wrapper.findAll('input[type="radio"]')[0]!.setValue(true);

    await addButton().trigger('click');
    await flushPromises();

    expect(create).toHaveBeenCalledWith(TEAM_ID, '<p>Ship it</p>', 'future');
    expect(wrapper.emitted('close')).toHaveLength(1);
    wrapper.unmount();
  });

  it('Ctrl + Enter in the editor adds the task', async () => {
    const { store, type, wrapper } = setup('stuck');
    const create = vi.spyOn(store, 'create').mockResolvedValue();
    await flushPromises();
    await type('<p>Ship it</p>');

    wrapper.findComponent(RichTextEditor).vm.$emit('submit');
    await flushPromises();

    expect(create).toHaveBeenCalledWith(TEAM_ID, '<p>Ship it</p>', 'stuck');
    wrapper.unmount();
  });

  it('shows a refusal in the dialog and stays open', async () => {
    const { store, addButton, type, wrapper } = setup();
    vi.spyOn(store, 'create').mockImplementation(async () => {
      store.error = 'invalid_task_content';
      throw new Error('refused');
    });
    await flushPromises();
    await type('<p>Ship it</p>');

    await addButton().trigger('click');
    await flushPromises();

    expect(wrapper.emitted('close')).toBeUndefined();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(store.error).toBeNull();
    wrapper.unmount();
  });
});
