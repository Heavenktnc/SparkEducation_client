import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useUserStore } from './user'
import { can } from '@/utils/permission'

export const usePermissionStore = defineStore('permission', () => {
  const user = useUserStore()
  const allows = computed(() => (code: string) => can(user.permissions, code))
  return { allows }
})
