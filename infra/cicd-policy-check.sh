#!/usr/bin/env bash
# Checks the pipeline roles from ott-cicd.yaml with the IAM policy simulator: escalation attempts
# must be denied, the actions a deploy needs must be allowed. Run after creating/updating the
# vyoma-ott-cicd stack (CloudShell is fine). Exits 1 if any result is not the expected one.
set -uo pipefail

ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGION=${AWS_REGION:-us-east-1}
CFN=arn:aws:iam::$ACCOUNT:role/vyoma-ott-cfn-deploy
GH=arn:aws:iam::$ACCOUNT:role/vyoma-ott-github-deploy
BOUNDARY=arn:aws:iam::$ACCOUNT:policy/vyoma-ott-app-role-boundary
EXEC_ROLE=arn:aws:iam::$ACCOUNT:role/vyoma-ott-dev-ecs-execution
OTHER_ROLE=arn:aws:iam::$ACCOUNT:role/some-other-team-role
SECRET=arn:aws:secretsmanager:$REGION:$ACCOUNT:secret:some-secret-AbCdEf
fail=0

# check <expected allowed|denied> <role> <action> <resource> [context entries...]
check() {
  local expected=$1 role=$2 action=$3 resource=$4; shift 4
  local args=(--policy-source-arn "$role" --action-names "$action" --resource-arns "$resource")
  [ $# -gt 0 ] && args+=(--context-entries "$@")
  local got
  got=$(aws iam simulate-principal-policy "${args[@]}" --query 'EvaluationResults[0].EvalDecision' --output text)
  [ "$got" = "allowed" ] && got=allowed || got=denied
  if [ "$got" = "$expected" ]; then echo "ok    $expected  ${role##*/} $action ${resource##*:}"
  else echo "FAIL  expected $expected, got $got: ${role##*/} $action ${resource##*:}"; fail=1; fi
}
bound="ContextKeyName=iam:PermissionsBoundary,ContextKeyValues=$BOUNDARY,ContextKeyType=string"
nobound="ContextKeyName=iam:PermissionsBoundary,ContextKeyValues=arn:aws:iam::aws:policy/AdministratorAccess,ContextKeyType=string"
ott_tag="ContextKeyName=aws:ResourceTag/project,ContextKeyValues=ott,ContextKeyType=string"
ott_req="ContextKeyName=aws:RequestTag/project,ContextKeyValues=ott,ContextKeyType=string"

echo "== CloudFormation execution role: escalation attempts (must be denied)"
check denied  $CFN iam:PutRolePolicy        $GH
check denied  $CFN iam:AttachRolePolicy     $GH
check denied  $CFN iam:UpdateAssumeRolePolicy $GH
check denied  $CFN iam:PutRolePolicy        $CFN
check denied  $CFN iam:CreatePolicyVersion  $BOUNDARY
check denied  $CFN iam:PutRolePolicy        $OTHER_ROLE "$bound"
check denied  $CFN iam:CreateRole           $EXEC_ROLE "$nobound"
check denied  $CFN iam:AttachRolePolicy     $EXEC_ROLE "$nobound"
check denied  $CFN iam:DeleteRolePermissionsBoundary $EXEC_ROLE
check denied  $CFN iam:PassRole             $GH
check denied  $CFN secretsmanager:GetSecretValue $SECRET
check denied  $CFN secretsmanager:TagResource $SECRET "$ott_req"
check denied  $CFN secretsmanager:PutResourcePolicy $SECRET "$ott_tag"

echo "== CloudFormation execution role: what a deploy needs (must be allowed)"
check allowed $CFN iam:CreateRole           $EXEC_ROLE "$bound"
check allowed $CFN iam:PutRolePolicy        $EXEC_ROLE "$bound"
check allowed $CFN iam:AttachRolePolicy     $EXEC_ROLE "$bound"
check allowed $CFN iam:PassRole             $EXEC_ROLE "ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string"
check allowed $CFN secretsmanager:CreateSecret "*" "$ott_req"
check allowed $CFN secretsmanager:UpdateSecret $SECRET "$ott_tag"
check allowed $CFN ecs:UpdateService        "*"

echo "== Boundary: a role under it cannot do IAM or read other secrets"
BOUNDARY_DOC=$(aws iam get-policy-version --policy-arn $BOUNDARY \
  --version-id "$(aws iam get-policy --policy-arn $BOUNDARY --query Policy.DefaultVersionId --output text)" \
  --query PolicyVersion.Document --output json)
check_boundary() {  # <expected> <action> <resource> [context entries...]
  local expected=$1 action=$2 resource=$3; shift 3
  local args=(--policy-input-list "$BOUNDARY_DOC" --action-names "$action" --resource-arns "$resource")
  [ $# -gt 0 ] && args+=(--context-entries "$@")
  local got
  got=$(aws iam simulate-custom-policy "${args[@]}" --query 'EvaluationResults[0].EvalDecision' --output text)
  [ "$got" = "allowed" ] || got=denied
  if [ "$got" = "$expected" ]; then echo "ok    $expected  boundary $action"
  else echo "FAIL  expected $expected, got $got: boundary $action"; fail=1; fi
}
check_boundary denied  iam:CreateUser "*"
check_boundary denied  iam:PutRolePolicy "*"
check_boundary denied  secretsmanager:GetSecretValue $SECRET
check_boundary allowed secretsmanager:GetSecretValue $SECRET "$ott_tag"
check_boundary denied  s3:GetObject "*"

echo "== GitHub deploy role"
check denied  $GH iam:CreateRole            "*"
check denied  $GH cloudformation:CreateChangeSet "arn:aws:cloudformation:$REGION:$ACCOUNT:stack/vyoma-ott-cicd/x"
check allowed $GH cloudformation:CreateChangeSet "arn:aws:cloudformation:$REGION:$ACCOUNT:stack/vyoma-ott-dev-app/x"
check allowed $GH iam:PassRole              $CFN "ContextKeyName=iam:PassedToService,ContextKeyValues=cloudformation.amazonaws.com,ContextKeyType=string"

echo "== GitHub deploy role: schema task (only the schema task, only the app's ECS roles)"
ecs_tasks="ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string"
dev_cluster="ContextKeyName=ecs:cluster,ContextKeyValues=arn:aws:ecs:$REGION:$ACCOUNT:cluster/vyoma-ott-dev,ContextKeyType=string"
check allowed $GH ecs:RunTask  "arn:aws:ecs:$REGION:$ACCOUNT:task-definition/vyoma-ott-dev-schema:3" "$dev_cluster"
check denied  $GH ecs:RunTask  "arn:aws:ecs:$REGION:$ACCOUNT:task-definition/vyoma-ott-dev-web:3" "$dev_cluster"
check denied  $GH ecs:RunTask  "arn:aws:ecs:$REGION:$ACCOUNT:task-definition/other-team:1" "$dev_cluster"
check allowed $GH iam:PassRole $EXEC_ROLE "$ecs_tasks"
check denied  $GH iam:PassRole $OTHER_ROLE "$ecs_tasks"
check denied  $GH iam:PassRole $EXEC_ROLE "ContextKeyName=iam:PassedToService,ContextKeyValues=lambda.amazonaws.com,ContextKeyType=string"
check denied  $GH ecs:UpdateService "*"

[ $fail = 0 ] && echo "All checks passed." || { echo "Some checks FAILED."; exit 1; }
