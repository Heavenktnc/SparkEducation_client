import {defineStore} from 'pinia'
import {clearToken, setToken} from '@/utils/auth'

/** 会话接口返回的账号资料，字段与 sa_system_user 的公开列对应。 */
export interface SessionProfile {
    username: string
    roles: string[]
    permissions?: string[]
    account?: string | null
    phoneNumber?: string | null
    mail?: string | null
    address?: string | null
}

/** 管理台预设头像，与 Portrait 组件的 index/color 对应；数据库暂无头像列，仅保存于当前会话。 */
export const avatarOptions = [
    {index: 0, color: '#ffd8b5'},
    {index: 1, color: '#ffcfac'},
    {index: 2, color: '#ffe0c2'},
    {index: 3, color: '#c9e6da'},
    {index: 4, color: '#ffe1d6'},
    {index: 5, color: '#d9d3f0'},
] as const

/** 未选择头像时使用的默认样式，与顶栏原有头像保持一致。 */
const defaultAvatar = avatarOptions[1]

export const useUserStore = defineStore('user', {
    state: () => ({
        // 只有后端会话校验成功后才标记为已登录。
        authenticated: false,
        sessionError: '',
        username: '',
        roles: [] as string[],
        permissions: [] as string[],
        // 以下资料来自会话接口，编辑弹窗保存时暂只更新本地状态。
        account: '',
        phoneNumber: '',
        mail: '',
        address: '',
        avatarIndex: defaultAvatar.index as number,
        avatarColor: defaultAvatar.color as string,
    }),
    actions: {
        signIn(token: string, profile: SessionProfile) {
            setToken(token)
            Object.assign(this, {
                authenticated: true,
                sessionError: '',
                username: profile.username,
                roles: profile.roles,
                permissions: profile.permissions ?? [],
                account: profile.account ?? '',
                phoneNumber: profile.phoneNumber ?? '',
                mail: profile.mail ?? '',
                address: profile.address ?? '',
                avatarIndex: defaultAvatar.index,
                avatarColor: defaultAvatar.color,
            })
        },
        signOut(message = '') {
            clearToken()
            this.$reset()
            this.sessionError = message
        },
        /** 更新当前会话的个人信息，仅修改本地状态，不发起网络请求。 */
        updateProfile(profile: {
            username: string
            phoneNumber: string
            mail: string
            address: string
            avatarIndex: number
            avatarColor: string
        }) {
            this.username = profile.username
            this.phoneNumber = profile.phoneNumber
            this.mail = profile.mail
            this.address = profile.address
            this.avatarIndex = profile.avatarIndex
            this.avatarColor = profile.avatarColor
        },
    },
})
