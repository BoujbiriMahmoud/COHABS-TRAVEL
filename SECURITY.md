# Security policy

Private hackathon prototype; not approved for live residents, real payments or physical access.

Report vulnerabilities privately to the repository owner via an agreed team channel; do not publish exploit details or sensitive evidence in public issues. Do not test Cohabs production systems. Test only the local prototype or explicitly authorized sandbox.

Baseline: applicable OWASP ASVS Level 2 controls, least privilege, object-level authorization, validated inputs, private media, safe session management, auditable actions, transactional bookings, mock payment and time-limited access. Avoid logging personal data or secrets. Document findings and residual risks. Run dependency, secret, container and dynamic scans as implementation becomes available.

If a credential is committed, notify the owner, revoke/rotate it promptly and coordinate history cleanup; deleting a file alone is insufficient.
