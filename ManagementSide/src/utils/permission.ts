export function can(grants: string[], required: string) {
    return grants.includes('*') || grants.includes(required)
}
