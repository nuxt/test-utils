<template>
  <div>
    <h1 data-testid="page-title">
      Vapor example
    </h1>
    <nav>
      <ul>
        <li>
          <NuxtLink
            to="/counter"
            data-testid="nav-counter"
          >
            Counter
          </NuxtLink>
        </li>
        <li>
          <NuxtLink
            to="/vapor-wrapper"
            data-testid="nav-vapor-wrapper"
          >
            Vapor Wrapper
          </NuxtLink>
        </li>
      </ul>
    </nav>
  </div>
</template>
